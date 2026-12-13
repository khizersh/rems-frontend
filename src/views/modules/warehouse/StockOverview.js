import React, { useContext, useEffect, useState } from "react";
import { MainContext } from "context/MainContext";
import { useHistory, useLocation } from "react-router-dom";
import {
  FaWarehouse,
  FaBoxes,
  FaChartLine,
  FaExclamationTriangle,
  FaSearch,
  FaExchangeAlt,
  FaSlidersH,
  FaClipboardList,
  FaArrowRight,
  FaLock,
  FaUnlock,
} from "react-icons/fa";
import { IoArrowBackOutline, IoRefresh } from "react-icons/io5";
import { MdInventory, MdOutlineInventory2 } from "react-icons/md";
import DynamicTableComponent from "components/table/DynamicTableComponent";
import httpService from "utility/httpService";
import {
  getStockByWarehouse,
  getInventorySummary,
  getAllWarehousesForDropdown,
  getLowStockItems,
  formatQuantity,
  formatCurrency,
  getPhysicalQty,
  getInvoicedQty,
  getAdjustedQty,
  getUninvoicedQty,
  getIssuableQty,
  getInvoiceRate,
  getAvailableStockValue,
  reserveStock,
  releaseReservedStock,
} from "service/WarehouseService";

export default function StockOverview() {
  const { loading, setLoading, notifyError, notifySuccess } = useContext(MainContext);
  const history = useHistory();
  const location = useLocation();

  const searchParams = new URLSearchParams(location.search);
  const initialWarehouseId = searchParams.get("warehouseId") || "";

  const [warehouses, setWarehouses] = useState([]);
  const [selectedWarehouse, setSelectedWarehouse] = useState(initialWarehouseId);
  const [stocks, setStocks] = useState([]);
  const [summary, setSummary] = useState([]);
  const [lowStockItems, setLowStockItems] = useState([]);
  const [items, setItems] = useState({});
  const [searchText, setSearchText] = useState("");
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [reservationAction, setReservationAction] = useState(null);
  const [reservationQuantity, setReservationQuantity] = useState("");
  const [reservationError, setReservationError] = useState("");
  const [reservationLoading, setReservationLoading] = useState(false);

  // KPI Stats
  const [stats, setStats] = useState({
    totalItems: 0,
    totalQuantity: 0,
    totalIssuable: 0,
    totalValue: 0,
    lowStockCount: 0,
  });

  useEffect(() => {
    fetchWarehouses();
    fetchLowStockItems();
    fetchItems();
  }, []);

  useEffect(() => {
    if (selectedWarehouse) {
      fetchStockData();
      fetchSummary();
    }
  }, [selectedWarehouse, page, pageSize]);

  const fetchWarehouses = async () => {
    try {
      const organization = JSON.parse(localStorage.getItem("organization")) || {};
      const response = await getAllWarehousesForDropdown(organization?.organizationId || 1);
      const warehouseList = response.data?.content || [];
      setWarehouses(warehouseList);

      // Auto-select first warehouse if none selected
      if (!selectedWarehouse && warehouseList.length > 0) {
        setSelectedWarehouse(warehouseList[0].id.toString());
      }
    } catch (err) {
      notifyError("Failed to load warehouses", 4000);
    }
  };

  const fetchItems = async () => {
    try {
      const organization = JSON.parse(localStorage.getItem("organization")) || {};
      const orgId = organization?.organizationId || 1;
      const response = await httpService.get(`/items/${orgId}/list`);
      const itemsMap = {};
      (response.data || []).forEach((item) => {
        itemsMap[item.id] = item;
      });
      setItems(itemsMap);
    } catch (err) {
      console.error("Failed to load items");
    }
  };

  const fetchStockData = async () => {
    if (!selectedWarehouse) return;
    setLoading(true);
    try {
      const payload = {
        id: parseInt(selectedWarehouse),
        page: page,
        size: pageSize,
        sortBy: "id",
        sortDir: "desc",
      };
      const response = await getStockByWarehouse(payload);
      const data = response.data;

      setStocks(data.content || []);
      setTotalPages(data.totalPages);
      setTotalElements(data.totalElements);
    } catch (err) {
      notifyError("Failed to load stock data", 4000);
    } finally {
      setLoading(false);
    }
  };

  const fetchSummary = async () => {
    if (!selectedWarehouse) return;
    try {
      const response = await getInventorySummary(selectedWarehouse);
      const summaryData = response.data || [];
      setSummary(summaryData);

      // Calculate stats
      const totalItems = summaryData.length;
      const totalQuantity = summaryData.reduce((acc, item) => acc + getPhysicalQty(item), 0);
      const totalIssuable = summaryData.reduce((acc, item) => acc + getIssuableQty(item), 0);
      const totalValue = summaryData.reduce((acc, item) => acc + getAvailableStockValue(item), 0);
      const lowStockCount = summaryData.filter((item) => getIssuableQty(item) <= 10).length;

      setStats({ totalItems, totalQuantity, totalIssuable, totalValue, lowStockCount });
    } catch (err) {
      console.error("Failed to load summary");
    }
  };

  const fetchLowStockItems = async () => {
    try {
      const response = await getLowStockItems(10);
      setLowStockItems(response.data || []);
    } catch (err) {
      console.error("Failed to load low stock items");
    }
  };

  const filteredStocks = stocks.filter((stock) => {
    const item = items[stock.itemId];
    const itemName = item?.name?.toLowerCase() || "";
    return searchText === "" || itemName.includes(searchText.toLowerCase());
  });

  const selectedWarehouseName = warehouses.find(
    (w) => w.id.toString() === selectedWarehouse
  )?.name;

  const summaryByItem = {};
  summary.forEach((s) => {
    summaryByItem[s.itemId] = s;
  });
  // Prefer the summary row (has issuable/valued fields); fall back to the raw stock row
  const rowOf = (stock) => ({ ...stock, ...(summaryByItem[stock.itemId] || {}) });
  const openReservationAction = (action, rawStock) => {
    setReservationAction({ action, stock: rowOf(rawStock) });
    setReservationQuantity("");
    setReservationError("");
  };

  const handleReservationSubmit = async (e) => {
    e.preventDefault();
    const quantity = Number(reservationQuantity);
    const { action, stock } = reservationAction;
    if (!Number.isFinite(quantity) || quantity <= 0) {
      setReservationError("Quantity must be greater than 0.");
      return;
    }

    const limit =
      action === "reserve" ? getIssuableQty(stock) : Number(stock.reservedQuantity || 0);
    if (quantity > limit) {
      setReservationError(
        action === "reserve"
          ? `Cannot reserve more than the issuable quantity (${formatQuantity(limit)}).`
          : `Cannot release more than the reserved quantity (${formatQuantity(limit)}).`
      );
      return;
    }

    setReservationLoading(true);
    try {
      const request =
        action === "reserve" ? reserveStock : releaseReservedStock;
      const response = await request(
        Number(selectedWarehouse),
        Number(stock.itemId),
        quantity
      );
      notifySuccess(
        response.responseMessage ||
          (action === "reserve"
            ? "Stock reserved successfully."
            : "Reservation released successfully."),
        4000
      );
      setReservationAction(null);
      setReservationQuantity("");
      await Promise.all([fetchStockData(), fetchSummary()]);
    } catch (err) {
      notifyError(err.data || err.message || "Failed to update stock reservation.", 4000);
    } finally {
      setReservationLoading(false);
    }
  };

  const tableColumns = [
    {
      header: "Item",
      field: "itemId",
      render: (value, rawStock) => {
        const stock = rowOf(rawStock);
        const item = items[stock.itemId];
        const isLowStock = getIssuableQty(stock) <= 10;
        return (
          <div className="flex items-center">
            <div className={`p-2 rounded-lg mr-3 ${isLowStock ? "bg-red-50" : "bg-indigo-50"}`}>
              <FaBoxes className={isLowStock ? "text-red-500" : "text-indigo-500"} />
            </div>
            <div>
              <p className="font-medium text-gray-800">{item?.name || `Item #${stock.itemId}`}</p>
              <p className="text-xs text-gray-500">{item?.code || "-"}</p>
            </div>
          </div>
        );
      },
    },
    {
      header: "Physical Qty",
      field: "quantity",
      render: (value, rawStock) => (
        <span className="font-mono">{formatQuantity(getPhysicalQty(rowOf(rawStock)))}</span>
      ),
    },
    {
      header: "Invoiced / Expense",
      field: "confirmedOrExpenseQuantity",
      render: (value, rawStock) => (
        <span className="font-mono text-blue-600">{formatQuantity(getInvoicedQty(rowOf(rawStock)))}</span>
      ),
    },
    {
      header: "Adjusted",
      field: "adjustedQuantity",
      render: (value, rawStock) => (
        <span className="font-mono text-indigo-600">{formatQuantity(getAdjustedQty(rowOf(rawStock)))}</span>
      ),
    },
    {
      header: "Uninvoiced",
      field: "uninvoicedQuantity",
      render: (value, rawStock) => (
        <span className="font-mono text-gray-500">{formatQuantity(getUninvoicedQty(rowOf(rawStock)))}</span>
      ),
    },
    {
      header: "Reserved",
      field: "reservedQuantity",
      render: (value, rawStock) => (
        <span className="font-mono text-orange-600">{formatQuantity(rowOf(rawStock).reservedQuantity)}</span>
      ),
    },
    {
      header: "Issuable",
      field: "issuableQuantity",
      render: (value, rawStock) => (
        <span className="font-mono font-bold text-green-600">
          {formatQuantity(getIssuableQty(rowOf(rawStock)))}
        </span>
      ),
    },
    {
      header: "Avg Rate",
      field: "averageRate",
      render: (value, rawStock) => (
        <span className="font-mono">{formatCurrency(getInvoiceRate(rowOf(rawStock)))}</span>
      ),
    },
    {
      header: "Available Stock Value",
      field: "totalValue",
      render: (value, rawStock) => (
        <span className="font-mono font-bold">
          {formatCurrency(getAvailableStockValue(rowOf(rawStock)))}
        </span>
      ),
    },
    {
      header: "Status",
      field: "quantity",
      render: (value, rawStock) => {
        const stock = rowOf(rawStock);
        const physical = getPhysicalQty(stock);
        if (stock.physicalStockStatus === "OUT_OF_STOCK" || physical <= 0) {
          return (
            <span className="px-2 py-1 rounded-full text-xs font-bold bg-red-100 text-red-800">
              Out of Stock
            </span>
          );
        }
        if (getIssuableQty(stock) <= 10) {
          return (
            <span className="px-2 py-1 rounded-full text-xs font-bold bg-yellow-100 text-yellow-800">
              Low Issuable
            </span>
          );
        }
        return (
          <span className="px-2 py-1 rounded-full text-xs font-bold bg-green-100 text-green-800">
            OK
          </span>
        );
      },
    },
  ];

  const tableActions = [
    {
      icon: FaChartLine,
      title: "View Ledger",
      className: "text-blue-600",
      onClick: (stock) =>
        history.push(
          `/dashboard/warehouse/stock-ledger?warehouseId=${selectedWarehouse}&itemId=${stock.itemId}`
        ),
    },
    {
      icon: FaSlidersH,
      title: "Adjust",
      className: "text-indigo-600",
      onClick: (stock) =>
        history.push(
          `/dashboard/warehouse/stock-adjustment?warehouseId=${selectedWarehouse}&itemId=${stock.itemId}`
        ),
    },
    {
      icon: FaExchangeAlt,
      title: "Transfer",
      className: "text-green-600",
      onClick: (stock) =>
        history.push(
          `/dashboard/warehouse/stock-transfer?fromWarehouseId=${selectedWarehouse}&itemId=${stock.itemId}`
        ),
    },
    {
      icon: FaLock,
      title: "Reserve",
      className: "text-orange-600",
      condition: (rawStock) => getIssuableQty(rowOf(rawStock)) > 0,
      onClick: (stock) => openReservationAction("reserve", stock),
    },
    {
      icon: FaUnlock,
      title: "Release Reservation",
      className: "text-cyan-600",
      condition: (rawStock) => Number(rowOf(rawStock).reservedQuantity || 0) > 0,
      onClick: (stock) => openReservationAction("release", stock),
    },
  ];

  return (
    <div className="relative flex flex-col min-w-0 break-words w-full mb-6 border-0">
      {/* Header */}
      <div className="mb-4 py-4">
        <h6 className="text-blueGray-700 text-lg font-bold uppercase flex items-center">
          <button onClick={() => history.goBack()} className="mr-3">
            <IoArrowBackOutline className="text-xl" style={{ color: "#64748b" }} />
          </button>
          <MdInventory className="mr-2" style={{ color: "#10b981" }} />
          Stock Overview
        </h6>
      </div>

      {/* Warehouse Selector */}
      <div className="bg-white rounded-xl shadow-lg border border-gray-200 p-4 mb-6">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <FaWarehouse className="text-indigo-600" />
            <span className="font-medium text-gray-700">Select Warehouse:</span>
          </div>
          <select
            value={selectedWarehouse}
            onChange={(e) => setSelectedWarehouse(e.target.value)}
            className="p-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 min-w-64"
          >
            <option value="">-- Select Warehouse --</option>
            {warehouses.map((wh) => (
              <option key={wh.id} value={wh.id}>
                {wh.code} - {wh.name}
              </option>
            ))}
          </select>
          <button
            onClick={() => {
              fetchStockData();
              fetchSummary();
            }}
            className="p-2 text-gray-500 hover:text-indigo-600 hover:bg-gray-100 rounded-lg transition-colors"
            title="Refresh"
          >
            <IoRefresh className="text-lg" />
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      {selectedWarehouse && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          <div
            className="bg-white rounded-xl shadow-md p-4 border-l-4"
            style={{ borderLeftColor: "#6366f1" }}
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-gray-500 font-medium uppercase">Total Items</p>
                <p className="text-2xl font-bold text-gray-800">{stats.totalItems}</p>
              </div>
              <div className="p-3 rounded-full" style={{ backgroundColor: "#eef2ff" }}>
                <FaBoxes className="text-xl" style={{ color: "#6366f1" }} />
              </div>
            </div>
          </div>

          <div
            className="bg-white rounded-xl shadow-md p-4 border-l-4"
            style={{ borderLeftColor: "#10b981" }}
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-gray-500 font-medium uppercase">Physical Quantity</p>
                <p className="text-2xl font-bold text-gray-800">
                  {Number(stats.totalQuantity).toLocaleString()}
                </p>
                <p className="text-xs text-green-600 font-medium">
                  Issuable: {Number(stats.totalIssuable).toLocaleString()}
                </p>
              </div>
              <div className="p-3 rounded-full" style={{ backgroundColor: "#ecfdf5" }}>
                <MdOutlineInventory2 className="text-xl" style={{ color: "#10b981" }} />
              </div>
            </div>
          </div>

          <div
            className="bg-white rounded-xl shadow-md p-4 border-l-4"
            style={{ borderLeftColor: "#f59e0b" }}
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-gray-500 font-medium uppercase">Available Stock Value</p>
                <p className="text-xl font-bold text-gray-800">{formatCurrency(stats.totalValue)}</p>
              </div>
              <div className="p-3 rounded-full" style={{ backgroundColor: "#fffbeb" }}>
                <FaChartLine className="text-xl" style={{ color: "#f59e0b" }} />
              </div>
            </div>
          </div>

          <div
            className="bg-white rounded-xl shadow-md p-4 border-l-4"
            style={{ borderLeftColor: "#ef4444" }}
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-gray-500 font-medium uppercase">Low Issuable Items</p>
                <p className="text-2xl font-bold text-gray-800">{stats.lowStockCount}</p>
              </div>
              <div className="p-3 rounded-full" style={{ backgroundColor: "#fef2f2" }}>
                <FaExclamationTriangle className="text-xl" style={{ color: "#ef4444" }} />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Quick Actions */}
      {selectedWarehouse && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <button
            type="button"
            onClick={() => history.push(`/dashboard/warehouse/stock-adjustment?warehouseId=${selectedWarehouse}`)}
            className="bg-white rounded-xl shadow-md p-4 border-l-4 border border-gray-100 cursor-pointer hover:shadow-xl hover:-translate-y-1 transition-all duration-200 active:scale-[0.99] group text-left w-full focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-300"
            style={{ borderLeftColor: "#6366f1" }}
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-gray-500 font-medium uppercase">Stock Adjustment</p>
                <p className="text-sm font-medium text-gray-600">Increase or decrease stock manually</p>
                <p
                  className="text-xs font-semibold mt-2 inline-flex items-center"
                  style={{ color: "#6366f1" }}
                >
                  Open adjustment
                  <FaArrowRight className="ml-1 text-[10px] transition-transform group-hover:translate-x-1" />
                </p>
              </div>
              <div className="p-3 rounded-full" style={{ backgroundColor: "#eef2ff" }}>
                <FaSlidersH className="text-xl" style={{ color: "#6366f1" }} />
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => history.push(`/dashboard/warehouse/stock-transfer?fromWarehouseId=${selectedWarehouse}`)}
            className="bg-white rounded-xl shadow-md p-4 border-l-4 border border-gray-100 cursor-pointer hover:shadow-xl hover:-translate-y-1 transition-all duration-200 active:scale-[0.99] group text-left w-full focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-300"
            style={{ borderLeftColor: "#10b981" }}
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-gray-500 font-medium uppercase">Stock Transfer</p>
                <p className="text-sm font-medium text-gray-600">Move items to another warehouse</p>
                <p
                  className="text-xs font-semibold mt-2 inline-flex items-center"
                  style={{ color: "#10b981" }}
                >
                  Open transfer
                  <FaArrowRight className="ml-1 text-[10px] transition-transform group-hover:translate-x-1" />
                </p>
              </div>
              <div className="p-3 rounded-full" style={{ backgroundColor: "#ecfdf5" }}>
                <FaExchangeAlt className="text-xl" style={{ color: "#10b981" }} />
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => history.push(`/dashboard/warehouse/material-issue?warehouseId=${selectedWarehouse}`)}
            className="bg-white rounded-xl shadow-md p-4 border-l-4 border border-gray-100 cursor-pointer hover:shadow-xl hover:-translate-y-1 transition-all duration-200 active:scale-[0.99] group text-left w-full focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-orange-300"
            style={{ borderLeftColor: "#f59e0b" }}
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-gray-500 font-medium uppercase">Material Issue</p>
                <p className="text-sm font-medium text-gray-600">Issue stock to a project</p>
                <p
                  className="text-xs font-semibold mt-2 inline-flex items-center"
                  style={{ color: "#f59e0b" }}
                >
                  Open issue
                  <FaArrowRight className="ml-1 text-[10px] transition-transform group-hover:translate-x-1" />
                </p>
              </div>
              <div className="p-3 rounded-full" style={{ backgroundColor: "#fffbeb" }}>
                <FaClipboardList className="text-xl" style={{ color: "#f59e0b" }} />
              </div>
            </div>
          </button>
        </div>
      )}

      {/* Stock Table */}
      {selectedWarehouse && (
        <>
          {/* Search */}
          <div className="bg-white rounded-xl shadow-lg border border-gray-200 p-4 mb-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h3 className="font-bold text-gray-700">
                Inventory: {selectedWarehouseName}
              </h3>
              {/* <div className="relative">
                <FaSearch className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search items..."
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  className="pl-10 pr-4 py-2 border rounded-lg text-sm w-64 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div> */}
            </div>
          </div>

          <DynamicTableComponent
            fetchDataFunction={fetchStockData}
            setPage={setPage}
            setPageSize={setPageSize}
            pageSize={pageSize}
            page={page}
            data={filteredStocks}
            columns={tableColumns}
            totalPages={totalPages}
            totalElements={totalElements}
            loading={loading}
            title="Stock Overview"
            actions={tableActions}
          />
        </>
      )}

      {reservationAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4">
          <form
            onSubmit={handleReservationSubmit}
            className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl"
          >
            <h3 className="mb-2 text-lg font-bold text-gray-800">
              {reservationAction.action === "reserve" ? "Reserve Stock" : "Release Reservation"}
            </h3>
            <p className="mb-4 text-sm text-gray-600">
              {items[reservationAction.stock.itemId]?.name ||
                `Item #${reservationAction.stock.itemId}`}
              {" - "}
              {reservationAction.action === "reserve" ? "Issuable" : "Reserved"} quantity:{" "}
              {formatQuantity(
                reservationAction.action === "reserve"
                  ? getIssuableQty(reservationAction.stock)
                  : Number(reservationAction.stock.reservedQuantity || 0)
              )}
            </p>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Quantity
            </label>
            <input
              autoFocus
              type="number"
              step="0.0001"
              min="0.0001"
              max={
                reservationAction.action === "reserve"
                  ? getIssuableQty(reservationAction.stock)
                  : Number(reservationAction.stock.reservedQuantity || 0)
              }
              value={reservationQuantity}
              onChange={(e) => {
                setReservationQuantity(e.target.value);
                setReservationError("");
              }}
              className="mb-2 w-full rounded-lg border p-2 font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
              disabled={reservationLoading}
              required
            />
            {reservationError && (
              <p className="mb-3 text-sm text-red-600">{reservationError}</p>
            )}
            <div className="mt-4 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setReservationAction(null)}
                className="rounded-lg border px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                disabled={reservationLoading}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                disabled={reservationLoading}
              >
                {reservationLoading
                  ? "Saving..."
                  : reservationAction.action === "reserve"
                  ? "Reserve"
                  : "Release"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Low Stock Alert Section */}
      {lowStockItems.length > 0 && (
        <div className="bg-white rounded-xl shadow-lg border border-gray-200 mt-6">
          <div className="p-4 border-b border-gray-200 bg-red-50 rounded-t-xl">
            <div className="flex items-center">
              <FaExclamationTriangle className="text-red-500 mr-2" />
              <h3 className="font-bold text-red-800">Low Stock Alert</h3>
              <span className="ml-2 px-2 py-0.5 bg-red-500 text-white text-xs rounded-full">
                {lowStockItems.length}
              </span>
            </div>
          </div>
          <div className="p-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {lowStockItems.slice(0, 6).map((stock, index) => {
                const item = items[stock.itemId];
                return (
                  <div
                    key={index}
                    className="flex items-center justify-between p-3 bg-red-50 rounded-lg border border-red-100"
                  >
                    <div className="flex items-center">
                      <FaBoxes className="text-red-400 mr-2" />
                      <div>
                        <p className="font-medium text-gray-800 text-sm">
                          {item?.name || `Item #${stock.itemId}`}
                        </p>
                        <p className="text-xs text-gray-500">WH #{stock.warehouseId}</p>
                      </div>
                    </div>
                    <span className="font-mono font-bold text-red-600">
                      {formatQuantity(stock.quantity)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
