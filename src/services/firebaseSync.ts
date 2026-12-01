import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  getDocs,
  getDoc,
  writeBatch,
  DocumentReference,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  clearLastFirestoreError,
  OperationType,
} from '../firebase';
import {
  Product,
  Category,
  CompletedOrder,
  ProductOptionGroup,
  Supplier,
  Delivery,
  ShoppingListItem,
  PaymentMethodConfig,
  InventorySession,
  StockOutflowRecord,
  VatRateConfig,
  ParkAttendanceState,
  TicketCustomizationConfig,
  PredefinedDiscount,
  PrinterDeviceConfig,
  SeasonPass,
} from '../types';

// Sandbox Test Mode gate: when true, ZERO writes or deletes are ever sent to Cloud Firestore
let testModeActive = false;

export function setFirebaseSyncTestMode(enabled: boolean): void {
  testModeActive = enabled;
}

export function isFirebaseSyncTestMode(): boolean {
  return testModeActive;
}

export interface PosGlobalConfig {
  paymentMethods: PaymentMethodConfig[];
  discounts: PredefinedDiscount[];
  printers: PrinterDeviceConfig[];
  sellers?: string[];
  securityCode: string;
  updatedAt: string;
}

export interface LocalPosDataSnapshot {
  categories: Category[];
  optionGroups: ProductOptionGroup[];
  products: Product[];
  orders: CompletedOrder[];
  suppliers: Supplier[];
  deliveries: Delivery[];
  shoppingList: ShoppingListItem[];
  vatRates: VatRateConfig[];
  inventories: InventorySession[];
  stockOutflows: StockOutflowRecord[];
  parkAttendance: ParkAttendanceState;
  ticketConfig: TicketCustomizationConfig;
  posConfig: PosGlobalConfig;
  seasonPasses?: SeasonPass[];
}

// Sanitize a Firestore document ID so it strictly matches ^[a-zA-Z0-9_\-]+$ (<= 128 chars)
export function sanitizeFirestoreDocId(rawId: string, fallbackPrefix: string = 'doc'): string {
  const normalized = String(rawId || '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 120);

  return normalized || `${fallbackPrefix}-${Date.now()}`;
}

// Remove undefined or non-serializable fields for Firestore safety
function cleanForFirestore<T>(data: T): T {
  return JSON.parse(JSON.stringify(data));
}

// Keep Order documents well below Firestore's 1MB limit by omitting inline base64 product thumbnails
function cleanOrderForFirestore(order: CompletedOrder): CompletedOrder {
  const cloned = cleanForFirestore(order);
  if (Array.isArray(cloned.items)) {
    cloned.items = cloned.items.map((item) => {
      if (
        item.product &&
        typeof item.product.imageUrl === 'string' &&
        (item.product.imageUrl.startsWith('data:') || item.product.imageUrl.length > 2000)
      ) {
        const { imageUrl: _omitted, ...restProduct } = item.product;
        return {
          ...item,
          product: restProduct,
        };
      }
      return item;
    });
  }
  return cloned;
}

function reportListenerError(
  error: unknown,
  path: string,
  onError?: (err: unknown) => void
): void {
  onError?.(error);
  try {
    handleFirestoreError(error, OperationType.GET, path);
  } catch {
    // Error logged in structured JSON format & broadcast to subscribers
  }
}

async function commitChunkedWrites(
  operations: Array<{ ref: DocumentReference; data: unknown }>,
  pathContext: string
): Promise<number> {
  if (testModeActive || operations.length === 0) return 0;

  const CHUNK_SIZE = 350;
  let committed = 0;

  for (let i = 0; i < operations.length; i += CHUNK_SIZE) {
    const slice = operations.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const op of slice) {
      batch.set(op.ref, op.data);
    }
    try {
      await batch.commit();
      committed += slice.length;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, pathContext);
    }
  }

  clearLastFirestoreError();
  return committed;
}

/**
 * Bootstrap Cloud Firestore with the user's current local data ONLY for collections/docs
 * that are currently empty in Firestore. Preserves all local customizations (products, options,
 * invoices, Billetweb config, sales) instead of overwriting them with factory defaults.
 */
export async function syncLocalStateToCloudIfEmpty(
  local: LocalPosDataSnapshot
): Promise<{ seededCollections: string[]; totalDocsWritten: number }> {
  if (testModeActive) {
    return { seededCollections: [], totalDocsWritten: 0 };
  }
  const seededCollections: string[] = [];
  const pendingWrites: Array<{ ref: DocumentReference; data: unknown }> = [];

  try {
    const [
      productsSnap,
      categoriesSnap,
      optionsSnap,
      ordersSnap,
      suppliersSnap,
      deliveriesSnap,
      shoppingSnap,
      vatSnap,
      inventoriesSnap,
      outflowsSnap,
      parkDoc,
      ticketDoc,
      posConfigDoc,
    ] = await Promise.all([
      getDocs(collection(db, 'products')),
      getDocs(collection(db, 'categories')),
      getDocs(collection(db, 'option_groups')),
      getDocs(collection(db, 'orders')),
      getDocs(collection(db, 'suppliers')),
      getDocs(collection(db, 'deliveries')),
      getDocs(collection(db, 'shopping_list')),
      getDocs(collection(db, 'vat_rates')),
      getDocs(collection(db, 'inventories')),
      getDocs(collection(db, 'stock_outflows')),
      getDoc(doc(db, 'settings', 'park_attendance')),
      getDoc(doc(db, 'settings', 'ticket_config')),
      getDoc(doc(db, 'settings', 'pos_config')),
    ]);

    if (categoriesSnap.empty && local.categories.length > 0) {
      seededCollections.push('categories');
      for (const cat of local.categories) {
        const safeId = sanitizeFirestoreDocId(cat.id, 'cat');
        pendingWrites.push({
          ref: doc(db, 'categories', safeId),
          data: cleanForFirestore({ ...cat, id: safeId }),
        });
      }
    }

    if (optionsSnap.empty && local.optionGroups.length > 0) {
      seededCollections.push('option_groups');
      for (const grp of local.optionGroups) {
        const safeId = sanitizeFirestoreDocId(grp.id, 'opt');
        pendingWrites.push({
          ref: doc(db, 'option_groups', safeId),
          data: cleanForFirestore({ ...grp, id: safeId }),
        });
      }
    }

    if (productsSnap.empty && local.products.length > 0) {
      seededCollections.push('products');
      for (const prod of local.products) {
        const safeId = sanitizeFirestoreDocId(prod.id, 'prod');
        pendingWrites.push({
          ref: doc(db, 'products', safeId),
          data: cleanForFirestore({ ...prod, id: safeId }),
        });
      }
    }

    if (ordersSnap.empty && local.orders.length > 0) {
      seededCollections.push('orders');
      for (const ord of local.orders) {
        const safeId = sanitizeFirestoreDocId(ord.id, 'ord');
        pendingWrites.push({
          ref: doc(db, 'orders', safeId),
          data: cleanOrderForFirestore({ ...ord, id: safeId }),
        });
      }
    }

    if (suppliersSnap.empty && local.suppliers.length > 0) {
      seededCollections.push('suppliers');
      for (const sup of local.suppliers) {
        const safeId = sanitizeFirestoreDocId(sup.id, 'sup');
        pendingWrites.push({
          ref: doc(db, 'suppliers', safeId),
          data: cleanForFirestore({ ...sup, id: safeId }),
        });
      }
    }

    if (deliveriesSnap.empty && local.deliveries.length > 0) {
      seededCollections.push('deliveries');
      for (const del of local.deliveries) {
        const safeId = sanitizeFirestoreDocId(del.id, 'del');
        pendingWrites.push({
          ref: doc(db, 'deliveries', safeId),
          data: cleanForFirestore({ ...del, id: safeId }),
        });
      }
    }

    if (shoppingSnap.empty && local.shoppingList.length > 0) {
      seededCollections.push('shopping_list');
      for (const item of local.shoppingList) {
        const safeId = sanitizeFirestoreDocId(item.id, 'shop');
        pendingWrites.push({
          ref: doc(db, 'shopping_list', safeId),
          data: cleanForFirestore({ ...item, id: safeId }),
        });
      }
    }

    if (vatSnap.empty && local.vatRates.length > 0) {
      seededCollections.push('vat_rates');
      for (const rate of local.vatRates) {
        const safeId = sanitizeFirestoreDocId(rate.id, 'vat');
        pendingWrites.push({
          ref: doc(db, 'vat_rates', safeId),
          data: cleanForFirestore({ ...rate, id: safeId }),
        });
      }
    }

    if (inventoriesSnap.empty && local.inventories.length > 0) {
      seededCollections.push('inventories');
      for (const inv of local.inventories) {
        const safeId = sanitizeFirestoreDocId(inv.id, 'inv');
        pendingWrites.push({
          ref: doc(db, 'inventories', safeId),
          data: cleanForFirestore({ ...inv, id: safeId }),
        });
      }
    }

    if (outflowsSnap.empty && local.stockOutflows.length > 0) {
      seededCollections.push('stock_outflows');
      for (const out of local.stockOutflows) {
        const safeId = sanitizeFirestoreDocId(out.id, 'outflow');
        pendingWrites.push({
          ref: doc(db, 'stock_outflows', safeId),
          data: cleanForFirestore({ ...out, id: safeId }),
        });
      }
    }

    if (!parkDoc.exists()) {
      seededCollections.push('settings/park_attendance');
      pendingWrites.push({
        ref: doc(db, 'settings', 'park_attendance'),
        data: cleanForFirestore(local.parkAttendance),
      });
    }

    if (!ticketDoc.exists()) {
      seededCollections.push('settings/ticket_config');
      pendingWrites.push({
        ref: doc(db, 'settings', 'ticket_config'),
        data: cleanForFirestore(local.ticketConfig),
      });
    }

    if (!posConfigDoc.exists()) {
      seededCollections.push('settings/pos_config');
      pendingWrites.push({
        ref: doc(db, 'settings', 'pos_config'),
        data: cleanForFirestore(local.posConfig),
      });
    }

    const totalDocsWritten = await commitChunkedWrites(pendingWrites, 'bootstrap_sync');
    clearLastFirestoreError();
    return { seededCollections, totalDocsWritten };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'bootstrap_sync');
  }
}

/**
 * Explicitly push all current local state to Cloud Firestore (manual recovery / full push).
 */
export async function forcePushAllLocalDataToCloud(
  local: LocalPosDataSnapshot
): Promise<number> {
  if (testModeActive) return 0;
  const ops: Array<{ ref: DocumentReference; data: unknown }> = [];

  for (const cat of local.categories) {
    const safeId = sanitizeFirestoreDocId(cat.id, 'cat');
    ops.push({
      ref: doc(db, 'categories', safeId),
      data: cleanForFirestore({ ...cat, id: safeId }),
    });
  }

  for (const grp of local.optionGroups) {
    const safeId = sanitizeFirestoreDocId(grp.id, 'opt');
    ops.push({
      ref: doc(db, 'option_groups', safeId),
      data: cleanForFirestore({ ...grp, id: safeId }),
    });
  }

  for (const prod of local.products) {
    const safeId = sanitizeFirestoreDocId(prod.id, 'prod');
    ops.push({
      ref: doc(db, 'products', safeId),
      data: cleanForFirestore({ ...prod, id: safeId }),
    });
  }

  for (const ord of local.orders) {
    const safeId = sanitizeFirestoreDocId(ord.id, 'ord');
    ops.push({
      ref: doc(db, 'orders', safeId),
      data: cleanOrderForFirestore({ ...ord, id: safeId }),
    });
  }

  for (const sup of local.suppliers) {
    const safeId = sanitizeFirestoreDocId(sup.id, 'sup');
    ops.push({
      ref: doc(db, 'suppliers', safeId),
      data: cleanForFirestore({ ...sup, id: safeId }),
    });
  }

  for (const del of local.deliveries) {
    const safeId = sanitizeFirestoreDocId(del.id, 'del');
    ops.push({
      ref: doc(db, 'deliveries', safeId),
      data: cleanForFirestore({ ...del, id: safeId }),
    });
  }

  for (const item of local.shoppingList) {
    const safeId = sanitizeFirestoreDocId(item.id, 'shop');
    ops.push({
      ref: doc(db, 'shopping_list', safeId),
      data: cleanForFirestore({ ...item, id: safeId }),
    });
  }

  for (const rate of local.vatRates) {
    const safeId = sanitizeFirestoreDocId(rate.id, 'vat');
    ops.push({
      ref: doc(db, 'vat_rates', safeId),
      data: cleanForFirestore({ ...rate, id: safeId }),
    });
  }

  for (const inv of local.inventories) {
    const safeId = sanitizeFirestoreDocId(inv.id, 'inv');
    ops.push({
      ref: doc(db, 'inventories', safeId),
      data: cleanForFirestore({ ...inv, id: safeId }),
    });
  }

  for (const out of local.stockOutflows) {
    const safeId = sanitizeFirestoreDocId(out.id, 'outflow');
    ops.push({
      ref: doc(db, 'stock_outflows', safeId),
      data: cleanForFirestore({ ...out, id: safeId }),
    });
  }

  ops.push({
    ref: doc(db, 'settings', 'park_attendance'),
    data: cleanForFirestore(local.parkAttendance),
  });

  ops.push({
    ref: doc(db, 'settings', 'ticket_config'),
    data: cleanForFirestore(local.ticketConfig),
  });

  ops.push({
    ref: doc(db, 'settings', 'pos_config'),
    data: cleanForFirestore(local.posConfig),
  });

  if (Array.isArray(local.seasonPasses)) {
    for (const sp of local.seasonPasses) {
      const safeId = sanitizeFirestoreDocId(sp.id, 'pass');
      ops.push({
        ref: doc(db, 'season_passes', safeId),
        data: cleanForFirestore({ ...sp, id: safeId }),
      });
    }
  }

  ops.push({
    ref: doc(db, 'system', 'connection_test'),
    data: { ping: new Date().toISOString() },
  });

  return commitChunkedWrites(ops, 'force_push_all');
}

// ===================== PRODUCTS =====================
export function subscribeToProducts(
  onData: (products: Product[]) => void,
  onError?: (err: unknown) => void
) {
  try {
    return onSnapshot(
      collection(db, 'products'),
      (snapshot) => {
        clearLastFirestoreError();
        if (!snapshot.empty) {
          const list: Product[] = [];
          snapshot.forEach((d) => {
            list.push(d.data() as Product);
          });
          onData(list);
        }
      },
      (error) => reportListenerError(error, 'products', onError)
    );
  } catch (error) {
    reportListenerError(error, 'products', onError);
    return () => {};
  }
}

export async function saveProductToFirestore(product: Product) {
  if (testModeActive) return;
  const safeId = sanitizeFirestoreDocId(product.id, 'prod');
  try {
    await setDoc(doc(db, 'products', safeId), cleanForFirestore({ ...product, id: safeId }));
    clearLastFirestoreError();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `products/${safeId}`);
  }
}

export async function deleteProductFromFirestore(productId: string) {
  if (testModeActive) return;
  const safeId = sanitizeFirestoreDocId(productId, 'prod');
  try {
    await deleteDoc(doc(db, 'products', safeId));
    clearLastFirestoreError();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `products/${safeId}`);
  }
}

// ===================== CATEGORIES =====================
export function subscribeToCategories(
  onData: (categories: Category[]) => void,
  onError?: (err: unknown) => void
) {
  try {
    return onSnapshot(
      collection(db, 'categories'),
      (snapshot) => {
        clearLastFirestoreError();
        if (!snapshot.empty) {
          const list: Category[] = [];
          snapshot.forEach((d) => {
            list.push(d.data() as Category);
          });
          list.sort((a, b) => a.order - b.order);
          onData(list);
        }
      },
      (error) => reportListenerError(error, 'categories', onError)
    );
  } catch (error) {
    reportListenerError(error, 'categories', onError);
    return () => {};
  }
}

export async function saveCategoryToFirestore(category: Category) {
  if (testModeActive) return;
  const safeId = sanitizeFirestoreDocId(category.id, 'cat');
  try {
    await setDoc(doc(db, 'categories', safeId), cleanForFirestore({ ...category, id: safeId }));
    clearLastFirestoreError();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `categories/${safeId}`);
  }
}

export async function deleteCategoryFromFirestore(categoryId: string) {
  if (testModeActive) return;
  const safeId = sanitizeFirestoreDocId(categoryId, 'cat');
  try {
    await deleteDoc(doc(db, 'categories', safeId));
    clearLastFirestoreError();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `categories/${safeId}`);
  }
}

// ===================== OPTION GROUPS =====================
export function subscribeToOptionGroups(
  onData: (groups: ProductOptionGroup[]) => void,
  onError?: (err: unknown) => void
) {
  try {
    return onSnapshot(
      collection(db, 'option_groups'),
      (snapshot) => {
        clearLastFirestoreError();
        const list: ProductOptionGroup[] = [];
        snapshot.forEach((d) => {
          list.push(d.data() as ProductOptionGroup);
        });
        onData(list);
      },
      (error) => reportListenerError(error, 'option_groups', onError)
    );
  } catch (error) {
    reportListenerError(error, 'option_groups', onError);
    return () => {};
  }
}

export async function saveOptionGroupToFirestore(group: ProductOptionGroup) {
  if (testModeActive) return;
  const safeId = sanitizeFirestoreDocId(group.id, 'opt');
  try {
    await setDoc(doc(db, 'option_groups', safeId), cleanForFirestore({ ...group, id: safeId }));
    clearLastFirestoreError();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `option_groups/${safeId}`);
  }
}

export async function deleteOptionGroupFromFirestore(groupId: string) {
  if (testModeActive) return;
  const safeId = sanitizeFirestoreDocId(groupId, 'opt');
  try {
    await deleteDoc(doc(db, 'option_groups', safeId));
    clearLastFirestoreError();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `option_groups/${safeId}`);
  }
}

// ===================== ORDERS (VENTES) =====================
export function subscribeToOrders(
  onData: (orders: CompletedOrder[]) => void,
  onError?: (err: unknown) => void
) {
  try {
    return onSnapshot(
      collection(db, 'orders'),
      (snapshot) => {
        clearLastFirestoreError();
        const list: CompletedOrder[] = [];
        snapshot.forEach((d) => {
          list.push(d.data() as CompletedOrder);
        });
        list.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
        onData(list);
      },
      (error) => reportListenerError(error, 'orders', onError)
    );
  } catch (error) {
    reportListenerError(error, 'orders', onError);
    return () => {};
  }
}

export async function saveOrderToFirestore(order: CompletedOrder) {
  if (testModeActive) return;
  const safeId = sanitizeFirestoreDocId(order.id, 'ord');
  try {
    const cleaned = cleanOrderForFirestore({ ...order, id: safeId });
    await setDoc(doc(db, 'orders', safeId), cleaned);
    clearLastFirestoreError();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `orders/${safeId}`);
  }
}

export async function deleteOrderFromFirestore(orderId: string) {
  if (testModeActive) return;
  const safeId = sanitizeFirestoreDocId(orderId, 'ord');
  try {
    await deleteDoc(doc(db, 'orders', safeId));
    clearLastFirestoreError();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `orders/${safeId}`);
  }
}

export async function deleteAllOrdersFromFirestore(extraOrderIds: string[] = []): Promise<number> {
  if (testModeActive) return 0;
  try {
    const snap = await getDocs(collection(db, 'orders'));
    const refMap = new Map<string, DocumentReference>();

    snap.forEach((docSnap) => {
      refMap.set(docSnap.id, docSnap.ref);
    });

    for (const rawId of extraOrderIds) {
      const safeId = sanitizeFirestoreDocId(rawId, 'ord');
      if (safeId && !refMap.has(safeId)) {
        refMap.set(safeId, doc(db, 'orders', safeId));
      }
    }

    const refs = Array.from(refMap.values());
    if (refs.length === 0) {
      clearLastFirestoreError();
      return 0;
    }

    const CHUNK_SIZE = 350;
    let deletedCount = 0;

    for (let i = 0; i < refs.length; i += CHUNK_SIZE) {
      const slice = refs.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const ref of slice) {
        batch.delete(ref);
      }
      await batch.commit();
      deletedCount += slice.length;
    }

    clearLastFirestoreError();
    return deletedCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'orders');
  }
}

export async function updateKitchenOrderStatus(orderId: string, status: string) {
  if (testModeActive) return;
  const safeId = sanitizeFirestoreDocId(orderId, 'ord');
  try {
    const orderRef = doc(db, 'orders', safeId);
    await setDoc(
      orderRef,
      {
        kitchenStatus: status,
        ...(status === 'ready' ? { kitchenReadyAt: new Date().toISOString() } : {}),
      },
      { merge: true }
    );
    clearLastFirestoreError();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${safeId}`);
  }
}

// ===================== SUPPLIERS =====================
export function subscribeToSuppliers(
  onData: (suppliers: Supplier[]) => void,
  onError?: (err: unknown) => void
) {
  try {
    return onSnapshot(
      collection(db, 'suppliers'),
      (snapshot) => {
        clearLastFirestoreError();
        const list: Supplier[] = [];
        snapshot.forEach((d) => {
          list.push(d.data() as Supplier);
        });
        onData(list);
      },
      (error) => reportListenerError(error, 'suppliers', onError)
    );
  } catch (error) {
    reportListenerError(error, 'suppliers', onError);
    return () => {};
  }
}

export async function saveSupplierToFirestore(supplier: Supplier) {
  if (testModeActive) return;
  const safeId = sanitizeFirestoreDocId(supplier.id, 'sup');
  try {
    await setDoc(doc(db, 'suppliers', safeId), cleanForFirestore({ ...supplier, id: safeId }));
    clearLastFirestoreError();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `suppliers/${safeId}`);
  }
}

export async function deleteSupplierFromFirestore(supplierId: string) {
  if (testModeActive) return;
  const safeId = sanitizeFirestoreDocId(supplierId, 'sup');
  try {
    await deleteDoc(doc(db, 'suppliers', safeId));
    clearLastFirestoreError();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `suppliers/${safeId}`);
  }
}

// ===================== DELIVERIES =====================
export function subscribeToDeliveries(
  onData: (deliveries: Delivery[]) => void,
  onError?: (err: unknown) => void
) {
  try {
    return onSnapshot(
      collection(db, 'deliveries'),
      (snapshot) => {
        clearLastFirestoreError();
        const list: Delivery[] = [];
        snapshot.forEach((d) => {
          list.push(d.data() as Delivery);
        });
        list.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        onData(list);
      },
      (error) => reportListenerError(error, 'deliveries', onError)
    );
  } catch (error) {
    reportListenerError(error, 'deliveries', onError);
    return () => {};
  }
}

export async function saveDeliveryToFirestore(delivery: Delivery) {
  if (testModeActive) return;
  const safeId = sanitizeFirestoreDocId(delivery.id, 'del');
  try {
    await setDoc(doc(db, 'deliveries', safeId), cleanForFirestore({ ...delivery, id: safeId }));
    clearLastFirestoreError();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `deliveries/${safeId}`);
  }
}

export async function deleteDeliveryFromFirestore(deliveryId: string) {
  if (testModeActive) return;
  const safeId = sanitizeFirestoreDocId(deliveryId, 'del');
  try {
    await deleteDoc(doc(db, 'deliveries', safeId));
    clearLastFirestoreError();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `deliveries/${safeId}`);
  }
}

// ===================== SHOPPING LIST =====================
export function subscribeToShoppingList(
  onData: (items: ShoppingListItem[]) => void,
  onError?: (err: unknown) => void
) {
  try {
    return onSnapshot(
      collection(db, 'shopping_list'),
      (snapshot) => {
        clearLastFirestoreError();
        const list: ShoppingListItem[] = [];
        snapshot.forEach((d) => {
          list.push(d.data() as ShoppingListItem);
        });
        onData(list);
      },
      (error) => reportListenerError(error, 'shopping_list', onError)
    );
  } catch (error) {
    reportListenerError(error, 'shopping_list', onError);
    return () => {};
  }
}

export async function saveShoppingItemToFirestore(item: ShoppingListItem) {
  if (testModeActive) return;
  const safeId = sanitizeFirestoreDocId(item.id, 'shop');
  try {
    await setDoc(doc(db, 'shopping_list', safeId), cleanForFirestore({ ...item, id: safeId }));
    clearLastFirestoreError();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `shopping_list/${safeId}`);
  }
}

export async function deleteShoppingItemFromFirestore(itemId: string) {
  if (testModeActive) return;
  const safeId = sanitizeFirestoreDocId(itemId, 'shop');
  try {
    await deleteDoc(doc(db, 'shopping_list', safeId));
    clearLastFirestoreError();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `shopping_list/${safeId}`);
  }
}

// ===================== INVENTORIES =====================
export function subscribeToInventories(
  onData: (sessions: InventorySession[]) => void,
  onError?: (err: unknown) => void
) {
  try {
    return onSnapshot(
      collection(db, 'inventories'),
      (snapshot) => {
        clearLastFirestoreError();
        const list: InventorySession[] = [];
        snapshot.forEach((d) => {
          list.push(d.data() as InventorySession);
        });
        list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        onData(list);
      },
      (error) => reportListenerError(error, 'inventories', onError)
    );
  } catch (error) {
    reportListenerError(error, 'inventories', onError);
    return () => {};
  }
}

export async function saveInventoryToFirestore(session: InventorySession) {
  if (testModeActive) return;
  const safeId = sanitizeFirestoreDocId(session.id, 'inv');
  try {
    await setDoc(doc(db, 'inventories', safeId), cleanForFirestore({ ...session, id: safeId }));
    clearLastFirestoreError();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `inventories/${safeId}`);
  }
}

// ===================== STOCK OUTFLOWS =====================
export function subscribeToStockOutflows(
  onData: (records: StockOutflowRecord[]) => void,
  onError?: (err: unknown) => void
) {
  try {
    return onSnapshot(
      collection(db, 'stock_outflows'),
      (snapshot) => {
        clearLastFirestoreError();
        const list: StockOutflowRecord[] = [];
        snapshot.forEach((d) => {
          list.push(d.data() as StockOutflowRecord);
        });
        list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        onData(list);
      },
      (error) => reportListenerError(error, 'stock_outflows', onError)
    );
  } catch (error) {
    reportListenerError(error, 'stock_outflows', onError);
    return () => {};
  }
}

export async function saveStockOutflowToFirestore(record: StockOutflowRecord) {
  if (testModeActive) return;
  const safeId = sanitizeFirestoreDocId(record.id, 'outflow');
  try {
    await setDoc(doc(db, 'stock_outflows', safeId), cleanForFirestore({ ...record, id: safeId }));
    clearLastFirestoreError();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `stock_outflows/${safeId}`);
  }
}

// ===================== VAT RATES =====================
export function subscribeToVatRates(
  onData: (rates: VatRateConfig[]) => void,
  onError?: (err: unknown) => void
) {
  try {
    return onSnapshot(
      collection(db, 'vat_rates'),
      (snapshot) => {
        clearLastFirestoreError();
        if (!snapshot.empty) {
          const list: VatRateConfig[] = [];
          snapshot.forEach((d) => {
            list.push(d.data() as VatRateConfig);
          });
          list.sort((a, b) => b.rate - a.rate);
          onData(list);
        }
      },
      (error) => reportListenerError(error, 'vat_rates', onError)
    );
  } catch (error) {
    reportListenerError(error, 'vat_rates', onError);
    return () => {};
  }
}

export async function saveVatRateToFirestore(rate: VatRateConfig) {
  if (testModeActive) return;
  const safeId = sanitizeFirestoreDocId(rate.id, 'vat');
  try {
    await setDoc(doc(db, 'vat_rates', safeId), cleanForFirestore({ ...rate, id: safeId }));
    clearLastFirestoreError();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `vat_rates/${safeId}`);
  }
}

export async function deleteVatRateFromFirestore(rateId: string) {
  if (testModeActive) return;
  const safeId = sanitizeFirestoreDocId(rateId, 'vat');
  try {
    await deleteDoc(doc(db, 'vat_rates', safeId));
    clearLastFirestoreError();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `vat_rates/${safeId}`);
  }
}

// ===================== SEASON PASSES (PASS SAISON) =====================
export function subscribeToSeasonPasses(
  onData: (passes: SeasonPass[]) => void,
  onError?: (err: unknown) => void
) {
  try {
    return onSnapshot(
      collection(db, 'season_passes'),
      (snapshot) => {
        clearLastFirestoreError();
        const list: SeasonPass[] = [];
        snapshot.forEach((d) => {
          list.push(d.data() as SeasonPass);
        });
        list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        onData(list);
      },
      (error) => reportListenerError(error, 'season_passes', onError)
    );
  } catch (error) {
    reportListenerError(error, 'season_passes', onError);
    return () => {};
  }
}

export async function saveSeasonPassToFirestore(seasonPass: SeasonPass) {
  if (testModeActive) return;
  const safeId = sanitizeFirestoreDocId(seasonPass.id, 'pass');
  try {
    await setDoc(
      doc(db, 'season_passes', safeId),
      cleanForFirestore({ ...seasonPass, id: safeId })
    );
    clearLastFirestoreError();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `season_passes/${safeId}`);
  }
}

export async function deleteSeasonPassFromFirestore(passId: string) {
  if (testModeActive) return;
  const safeId = sanitizeFirestoreDocId(passId, 'pass');
  try {
    await deleteDoc(doc(db, 'season_passes', safeId));
    clearLastFirestoreError();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `season_passes/${safeId}`);
  }
}

// ===================== PARK ATTENDANCE (JAUGE PARC) =====================
export function subscribeToParkAttendance(
  onData: (state: ParkAttendanceState) => void,
  onError?: (err: unknown) => void
) {
  try {
    return onSnapshot(
      doc(db, 'settings', 'park_attendance'),
      (snap) => {
        clearLastFirestoreError();
        if (snap.exists()) {
          onData(snap.data() as ParkAttendanceState);
        }
      },
      (error) => reportListenerError(error, 'settings/park_attendance', onError)
    );
  } catch (error) {
    reportListenerError(error, 'settings/park_attendance', onError);
    return () => {};
  }
}

export async function saveParkAttendanceToFirestore(state: ParkAttendanceState) {
  if (testModeActive) return;
  try {
    await setDoc(doc(db, 'settings', 'park_attendance'), cleanForFirestore(state));
    clearLastFirestoreError();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/park_attendance');
  }
}

// ===================== TICKET, INVOICE & BILLETWEB CONFIG =====================
export function subscribeToTicketConfig(
  onData: (config: TicketCustomizationConfig) => void,
  onError?: (err: unknown) => void
) {
  try {
    return onSnapshot(
      doc(db, 'settings', 'ticket_config'),
      (snap) => {
        clearLastFirestoreError();
        if (snap.exists()) {
          onData(snap.data() as TicketCustomizationConfig);
        }
      },
      (error) => reportListenerError(error, 'settings/ticket_config', onError)
    );
  } catch (error) {
    reportListenerError(error, 'settings/ticket_config', onError);
    return () => {};
  }
}

export async function saveTicketConfigToFirestore(config: TicketCustomizationConfig) {
  if (testModeActive) return;
  try {
    await setDoc(doc(db, 'settings', 'ticket_config'), cleanForFirestore(config));
    clearLastFirestoreError();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/ticket_config');
  }
}

// ===================== POS GLOBAL CONFIG (PAYMENTS, DISCOUNTS, PRINTERS, PIN) =====================
export function subscribeToPosConfig(
  onData: (config: PosGlobalConfig) => void,
  onError?: (err: unknown) => void
) {
  try {
    return onSnapshot(
      doc(db, 'settings', 'pos_config'),
      (snap) => {
        clearLastFirestoreError();
        if (snap.exists()) {
          onData(snap.data() as PosGlobalConfig);
        }
      },
      (error) => reportListenerError(error, 'settings/pos_config', onError)
    );
  } catch (error) {
    reportListenerError(error, 'settings/pos_config', onError);
    return () => {};
  }
}

export async function savePosConfigToFirestore(config: PosGlobalConfig) {
  if (testModeActive) return;
  try {
    await setDoc(doc(db, 'settings', 'pos_config'), cleanForFirestore(config));
    clearLastFirestoreError();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/pos_config');
  }
}
