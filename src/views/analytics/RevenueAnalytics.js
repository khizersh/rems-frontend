import React, { useCallback, useEffect, useRef, useState, useContext } from "react";
import httpService from "../../utility/httpService.js";
import { MainContext } from "context/MainContext.js";
import DynamicTableComponentDateRange from "../../components/table/DynamicTableComponentDateRange.js";
import DynamicDetailsModal from "components/CustomerComponents/DynamicModal.js";
import LineChartDynamic from "components/CustomerComponents/LineChartDynamic.js";
import DateRangePicker from "components/CustomerComponents/DateRangePicker.js";
import { FaArrowDown, FaArrowUp, FaExchangeAlt, FaEye, FaInfoCircle } from "react-icons/fa";
import "./RevenueAnalytics.css";

const INITIAL_PAGE_SIZE = 10;
const DIRECTIONS = ["ALL", "RECEIVED", "PAID", "TRANSFER", "UNKNOWN"];

const initialDateRange = () => {
  const end = new Date();
  const start = new Date(end);
  start.setDate(start.getDate() - 7);
  return [start, end];
};

const formatDateForApi = (date) =>
  `${date.getDate()}-${date.getMonth() + 1}-${date.getFullYear()}`;

const formatCurrency = (value) =>
  `Rs. ${Number(value || 0).toLocaleString("en-PK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const nullableValue = (value) =>
  value === null || value === undefined || value === "" ? "—" : value;

const directionLabel = (direction) => {
  switch (direction) {
    case "RECEIVED":
      return "Received";
    case "PAID":
      return "Paid";
    case "TRANSFER_IN":
      return "Transfer in";
    case "TRANSFER_OUT":
      return "Transfer out";
    case "UNKNOWN":
      return "Unknown direction";
    default:
      return "Unknown direction";
  }
};

const directionStyle = (direction) => {
  if (direction === "RECEIVED") return "text-emerald-700 bg-emerald-50";
  if (direction === "PAID") return "text-rose-700 bg-rose-50";
  if (direction === "TRANSFER_IN" || direction === "TRANSFER_OUT") {
    return "text-indigo-700 bg-indigo-50";
  }
  return "text-amber-700 bg-amber-50";
};

const MetricCard = ({ label, value, note, icon: Icon, accent = "indigo" }) => {
  const accents = {
    emerald: { border: "#10b981", background: "#ecfdf5", color: "#047857" },
    rose: { border: "#f43f5e", background: "#fff1f2", color: "#be123c" },
    indigo: { border: "#6366f1", background: "#eef2ff", color: "#4338ca" },
    amber: { border: "#f59e0b", background: "#fffbeb", color: "#b45309" },
    slate: { border: "#94a3b8", background: "#f8fafc", color: "#475569" },
    cyan: { border: "#06b6d4", background: "#ecfeff", color: "#0e7490" },
  };
  const accentStyle = accents[accent] || accents.indigo;

  return (
    <div className="cash-flow-metric-card" style={{ borderLeftColor: accentStyle.border }}>
      <div className="cash-flow-metric-content">
        <div className="cash-flow-metric-copy">
          <p className="cash-flow-metric-label">{label}</p>
          <p className="cash-flow-metric-value">{value}</p>
          {note && <p className="cash-flow-metric-note">{note}</p>}
        </div>
        {Icon && (
          <span
            className="cash-flow-metric-icon"
            style={{ backgroundColor: accentStyle.background, color: accentStyle.color }}
          >
            <Icon />
          </span>
        )}
      </div>
    </div>
  );
};

export default function RevenueAnalytics() {
  const { notifyError } = useContext(MainContext);
  const notifyErrorRef = useRef(notifyError);
  notifyErrorRef.current = notifyError;
  const [accounts, setAccounts] = useState([]);
  const [accountId, setAccountId] = useState("");
  const [dateRange, setDateRange] = useState(initialDateRange);
  const [dateSelection, setDateSelection] = useState(dateRange);
  const [direction, setDirection] = useState("ALL");
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(INITIAL_PAGE_SIZE);
  const [overview, setOverview] = useState(null);
  const [activity, setActivity] = useState([]);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [activityLoading, setActivityLoading] = useState(false);
  const [selectedActivity, setSelectedActivity] = useState(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [startDate, endDate] = dateRange;
  const [selectedStartDate, selectedEndDate] = dateSelection;
  const formattedStartDate = formatDateForApi(startDate);
  const formattedEndDate = formatDateForApi(endDate);

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    try {
      const response = await httpService.post(
        "/revenue-analytics/cash-flow/overview",
        {
          startDate: formattedStartDate,
          endDate: formattedEndDate,
          accountId: accountId ? Number(accountId) : null,
        }
      );
      setOverview(response.data || null);
    } catch (err) {
      notifyErrorRef.current(
        err.message || "Failed to load cash-flow overview.",
        err.data || "",
        4000
      );
    } finally {
      setOverviewLoading(false);
    }
  }, [accountId, formattedStartDate, formattedEndDate]);

  const loadActivity = useCallback(async () => {
    setActivityLoading(true);
    try {
      const response = await httpService.post(
        "/revenue-analytics/cash-flow/activity",
        {
          startDate: formattedStartDate,
          endDate: formattedEndDate,
          accountId: accountId ? Number(accountId) : null,
          direction,
          page,
          size: pageSize,
        }
      );
      const pageData = response.data || {};
      setActivity(pageData.content || []);
      setTotalPages(pageData.totalPages || 0);
      setTotalElements(pageData.totalElements || 0);
    } catch (err) {
      notifyErrorRef.current(
        err.message || "Failed to load cash-flow activity.",
        err.data || "",
        4000
      );
    } finally {
      setActivityLoading(false);
    }
  }, [accountId, formattedStartDate, formattedEndDate, direction, page, pageSize]);

  useEffect(() => {
    const fetchAccounts = async () => {
      try {
        const organization = JSON.parse(localStorage.getItem("organization")) || null;
        if (!organization) return;
        const response = await httpService.get(
          `/organizationAccount/getAccountByOrgId/${organization.organizationId}`
        );
        setAccounts(response.data || []);
      } catch (err) {
        notifyErrorRef.current(
          err.message || "Failed to load accounts.",
          err.data || "",
          4000
        );
      }
    };
    fetchAccounts();
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    loadActivity();
  }, [loadActivity]);

  const changeAccount = (nextAccountId) => {
    setAccountId(nextAccountId);
    setPage(0);
  };

  const handleDateRangeChange = (update) => {
    setDateSelection(update);
    if (update[0] && update[1]) {
      setDateRange(update);
      setPage(0);
    }
  };

  const changeDirection = (nextDirection) => {
    setDirection(nextDirection);
    setPage(0);
  };

  const refreshAll = async () => {
    await Promise.all([loadOverview(), loadActivity()]);
  };

  const monthlyData = (overview?.monthly || [])
    .slice()
    .sort((a, b) => String(a.month).localeCompare(String(b.month)));
  const chartData =
    monthlyData.length > 0
      ? {
          labels: monthlyData.map((item) => {
            const [year, month] = String(item.month).split("-");
            const date = new Date(Number(year), Number(month) - 1, 1);
            return date.toLocaleString("en", { month: "short", year: "numeric" });
          }),
          datasets: [
            {
              label: "Received",
              data: monthlyData.map((item) => Number(item.period?.received || 0)),
              fill: false,
              borderColor: "#10b981",
              backgroundColor: "#10b981",
              tension: 0.35,
              pointRadius: 3,
            },
            {
              label: "Paid",
              data: monthlyData.map((item) => Number(item.period?.paid || 0)),
              fill: false,
              borderColor: "#f43f5e",
              backgroundColor: "#f43f5e",
              tension: 0.35,
              pointRadius: 3,
            },
          ],
        }
      : null;

  const currentBalances = overview?.currentBalances || {};
  const period = overview?.period || {};
  const tableColumns = [
    { header: "Date", field: "createdDate", render: (value) => nullableValue(value) },
    { header: "Account", field: "accountName", render: (value) => nullableValue(value) },
    {
      header: "Direction",
      field: "direction",
      render: (value, row) => {
        const color = directionStyle(row.direction);
        const Icon =
          row.direction === "RECEIVED"
            ? FaArrowDown
            : row.direction === "PAID"
            ? FaArrowUp
            : row.internalTransfer
            ? FaExchangeAlt
            : null;
        return (
          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${color}`}>
            {Icon && <Icon />}
            {directionLabel(row.direction)}
          </span>
        );
      },
    },
    {
      header: "Amount",
      field: "amount",
      render: (value, row) => (
        <span className="whitespace-nowrap font-mono font-semibold text-gray-800">
          {formatCurrency(row.amount)}
        </span>
      ),
    },
    {
      header: "Category",
      field: "transactionCategory",
      render: (value) => nullableValue(value),
    },
    { header: "Comments", field: "comments", render: (value) => nullableValue(value) },
    { header: "Project", field: "projectName", render: (value) => nullableValue(value) },
    { header: "Customer", field: "customerName", render: (value) => nullableValue(value) },
    { header: "Unit", field: "unitSerialNo", render: (value) => nullableValue(value) },
  ];

  const details = selectedActivity
    ? {
        "Cash Flow": {
          Direction: directionLabel(selectedActivity.direction),
          Amount: formatCurrency(selectedActivity.amount),
          "Internal Transfer": selectedActivity.internalTransfer ? "Yes" : "No",
          Account: nullableValue(selectedActivity.accountName),
          "Account Transaction Type": nullableValue(selectedActivity.accountTransactionType),
          "Transaction Category": nullableValue(selectedActivity.transactionCategory),
          Comments: nullableValue(selectedActivity.comments),
        },
        "Related Details": {
          "Project Name": nullableValue(selectedActivity.projectName),
          "Customer Name": nullableValue(selectedActivity.customerName),
          "Unit Serial No": nullableValue(selectedActivity.unitSerialNo),
          "Posting Date": nullableValue(selectedActivity.createdDate),
          "Ledger Entry ID": nullableValue(selectedActivity.id),
        },
      }
    : {};

  return (
    <div className="cash-flow-page">
      <div className="cash-flow-header">
        <div className="cash-flow-intro">
          <p className="cash-flow-eyebrow">
            Finance overview
          </p>
          <h1 className="cash-flow-title">Account Cash Flow</h1>
          <p className="cash-flow-description">
            Track money received and paid through organization accounts. These movements are not sales, expenses, or profit.
          </p>
        </div>
        <div className="cash-flow-header-filters">
          <div className="cash-flow-account-filter">
            <label className="cash-flow-filter-label">
              Organization account
            </label>
            <select
              value={accountId}
              onChange={(event) => changeAccount(event.target.value)}
              className="cash-flow-select"
            >
              <option value="">All accounts</option>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </select>
          </div>
          <div className="cash-flow-date-filter">
            <label className="cash-flow-filter-label">Period</label>
            <DateRangePicker
              startDate={selectedStartDate}
              endDate={selectedEndDate}
              onChange={handleDateRangeChange}
            />
            {(!selectedStartDate || !selectedEndDate) && (
              <p className="cash-flow-section-caption">
                Select both dates to update the report. The current period remains applied until then.
              </p>
            )}
          </div>
        </div>
      </div>

      <section className="cash-flow-section">
        <div className="cash-flow-section-heading">
          <div>
            <h2 className="cash-flow-section-title">Selected period</h2>
            <p className="cash-flow-section-caption">
              {formattedStartDate} to {formattedEndDate}
            </p>
          </div>
          {overviewLoading && <span className="cash-flow-loading">Updating overview…</span>}
        </div>
        <div className="cash-flow-period-grid">
          <MetricCard label="Received" value={formatCurrency(period.received)} note="Account money received" icon={FaArrowDown} accent="emerald" />
          <MetricCard label="Paid" value={formatCurrency(period.paid)} note="Account money paid" icon={FaArrowUp} accent="rose" />
          <MetricCard label="Net cash flow" value={formatCurrency(period.net)} note="Received minus paid" icon={FaExchangeAlt} accent="indigo" />
          <MetricCard label="Internal transfers in" value={formatCurrency(period.transferIn)} note="Transfer legs, not income" icon={FaExchangeAlt} accent="cyan" />
          <MetricCard label="Internal transfers out" value={formatCurrency(period.transferOut)} note="Transfer legs, not spending" icon={FaExchangeAlt} accent="cyan" />
          <MetricCard label="Unknown activity" value={formatCurrency(period.unknown)} note={`${Number(period.transactionCount || 0).toLocaleString()} ledger rows in this period`} icon={FaInfoCircle} accent="amber" />
        </div>
      </section>

      <section className="cash-flow-section">
        <h2 className="cash-flow-section-title cash-flow-section-title-spaced">Current balance snapshots</h2>
        <div className="cash-flow-snapshot-grid">
          <MetricCard
            label={accountId ? "Current account balance" : "Current account balance · all accounts"}
            value={formatCurrency(currentBalances.accountBalance)}
            note="Current snapshot, not period-specific"
            icon={FaExchangeAlt}
            accent="indigo"
          />
          <MetricCard
            label="Current customer receivables"
            value={formatCurrency(currentBalances.customerReceivables)}
            note="Organization-wide current snapshot"
            icon={FaArrowDown}
            accent="emerald"
          />
          <MetricCard
            label="Current vendor payables"
            value={formatCurrency(currentBalances.vendorPayables)}
            note="Organization-wide current snapshot"
            icon={FaArrowUp}
            accent="rose"
          />
        </div>
      </section>

      <LineChartDynamic
        chartData={chartData}
        title="Monthly account movements"
        subtitle="Cash flow · Received vs paid"
        emptyMessage="No account activity was recorded for this period."
        showDatePicker={false}
      />

      <section className="cash-flow-breakdown">
        <div className="cash-flow-breakdown-heading">
          <div>
            <h2 className="cash-flow-section-title">Account breakdown</h2>
            <p className="cash-flow-section-caption">
              Period movements by account; includes accounts with no activity.
            </p>
          </div>
        </div>
        <div className="cash-flow-breakdown-scroll">
          <table className="cash-flow-breakdown-table">
            <thead>
              <tr>
                <th>Account</th>
                <th>Current balance</th>
                <th>Received</th>
                <th>Paid</th>
                <th>Net</th>
              </tr>
            </thead>
            <tbody>
              {(overview?.accounts || []).length === 0 ? (
                <tr>
                  <td colSpan="5" className="cash-flow-empty-cell">
                    No account breakdown is available for this period.
                  </td>
                </tr>
              ) : (
                overview.accounts.map((account) => (
                  <tr key={account.accountId}>
                    <td className="cash-flow-account-name">{nullableValue(account.accountName)}</td>
                    <td>{formatCurrency(account.currentBalance)}</td>
                    <td className="cash-flow-received">{formatCurrency(account.period?.received)}</td>
                    <td className="cash-flow-paid">{formatCurrency(account.period?.paid)}</td>
                    <td className="cash-flow-net">{formatCurrency(account.period?.net)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {(overview?.limitations || []).length > 0 && (
        <section className="cash-flow-limitations">
          <div className="cash-flow-limitations-heading">
            <FaInfoCircle />
            <h2 className="font-bold">Report limitations</h2>
          </div>
          <ul className="cash-flow-limitations-list">
            {overview.limitations.map((limitation, index) => (
              <li key={`${index}-${limitation}`}>{limitation}</li>
            ))}
          </ul>
        </section>
      )}

      {/* <DynamicTableComponentDateRange
        fetchDataFunction={refreshAll}
        setPage={setPage}
        page={page}
        setPageSize={setPageSize}
        data={activity}
        columns={tableColumns}
        pageSize={pageSize}
        totalPages={totalPages}
        totalElements={totalElements}
        loading={activityLoading}
        title="Cash-flow activity"
        actions={[
          {
            icon: FaEye,
            onClick: (row) => {
              setSelectedActivity(row);
              setDetailsOpen(true);
            },
            title: "View details",
            className: "text-indigo-600",
          },
        ]}
        onChangeDate={handleDateRangeChange}
        startDate={selectedStartDate}
        endDate={selectedEndDate}
        changeTransactionType={changeDirection}
        selectTransactionType={direction}
        transactionTypes={DIRECTIONS}
      /> */}
      <DynamicDetailsModal
        isOpen={detailsOpen}
        onClose={() => setDetailsOpen(false)}
        data={details}
        title="Cash-flow activity details"
      />
    </div>
  );
}
