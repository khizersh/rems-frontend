import React, { useState, useEffect, useContext } from "react";
import { MainContext } from "context/MainContext";
import {
  processPayroll,
  getSlipsByOrgMonth,
  getSalarySlipById,
  markSlipPaid,
  markAllSlipsPaid,
  getOrgAccounts,
  getPayrollHistory,
  cancelPayroll,
  cancelSalarySlip,
  getOrgId,
  getLoggedInUserName,
  formatCurrency,
  MONTHS,
} from "service/HrService";
import { FaPlay, FaMoneyCheckAlt, FaCheckDouble, FaHistory, FaEye, FaBan, FaCreditCard, FaCalendarAlt, FaInfoCircle, FaChevronDown } from "react-icons/fa";
import { RxCross2 } from "react-icons/rx";

const STATUS_COLORS = {
  GENERATED: "#f59e0b",
  PAID: "#10b981",
  CANCELLED: "#ef4444",
  DRAFT: "#6b7280",
  PROCESSING: "#f59e0b",
  COMPLETED: "#10b981",
};

const ALERT_STYLES = {
  warning: { background: "#fef3c7", color: "#92400e" },
  error: { background: "#fee2e2", color: "#b91c1c" },
  success: { background: "#d1fae5", color: "#065f46" },
};

// Inline colours: bg-amber-500 / bg-gray-500 are missing from the pre-built tailwind.css
const StatusBadge = ({ status, className = "" }) => (
  <span
    className={`text-xs font-bold px-2 py-1 rounded-full ${className}`}
    style={{ background: STATUS_COLORS[status] || "#6b7280", color: "#fff", display: "inline-block" }}
  >
    {status}
  </span>
);

export default function PayrollPage() {
  const { setLoading, notifySuccess, notifyError } = useContext(MainContext);
  const orgId = getOrgId();
  const now = new Date();

  const [tab, setTab] = useState("PROCESS"); // PROCESS | SLIPS | HISTORY
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());

  // Salary Slips
  const [slips, setSlips] = useState([]);
  const [slipLoading, setSlipLoading] = useState(false);
  const [cancellingSlipId, setCancellingSlipId] = useState(null);
  const [slipCancellationError, setSlipCancellationError] = useState("");

  // Payroll History
  const [history, setHistory] = useState([]);
  const [histPage, setHistPage] = useState(0);
  const [histTotal, setHistTotal] = useState(0);

  // Process payroll
  const [processing, setProcessing] = useState(false);
  const [processResult, setProcessResult] = useState(null);
  const [processMessage, setProcessMessage] = useState(null); // { type: "warning" | "error", text }

  // Selected slip detail
  const [selectedSlip, setSelectedSlip] = useState(null);

  // Salary payment: payTarget is { type: "SINGLE", slip } or { type: "ALL" }
  const [accounts, setAccounts] = useState([]);
  const [payTarget, setPayTarget] = useState(null);
  const [payAccountId, setPayAccountId] = useState("");
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState("");
  const [lastBalance, setLastBalance] = useState(null);

  const fetchAccounts = async () => {
    if (!orgId) return;
    try {
      const res = await getOrgAccounts(orgId);
      setAccounts(res.data || []);
    } catch (err) {
      notifyError(err.message || "Failed to load accounts");
    }
  };

  const fetchSlips = async () => {
    if (!orgId) return;
    try {
      setSlipLoading(true);
      setLoading(true);
      const res = await getSlipsByOrgMonth(orgId, month, year);
      setSlips(res.data || []);
    } catch (err) {
      notifyError(err.message || "Failed to load salary slips");
    } finally {
      setSlipLoading(false);
      setLoading(false);
    }
  };

  const fetchHistory = async (page = histPage) => {
    if (!orgId) return;
    try {
      setLoading(true);
      const res = await getPayrollHistory(orgId, page, 10);
      const pg = res.data;
      setHistory(pg?.content || (Array.isArray(pg) ? pg : []));
      setHistTotal(pg?.totalElements || 0);
    } catch (err) {
      notifyError(err.message || "Failed to load payroll history");
    } finally {
      setLoading(false);
    }
  };

  // Reload the latest history page so a new or failed run is reflected
  const refreshHistory = () => {
    setHistPage(0);
    fetchHistory(0);
  };

  useEffect(() => {
    if (tab === "SLIPS") {
      fetchSlips();
      fetchAccounts();
    }
    if (tab === "HISTORY") fetchHistory();
  }, [tab, month, year, histPage]);

  const validateProcessInput = () => {
    if (!orgId) return "Please select an organization";
    if (!Number.isInteger(month) || month < 1 || month > 12) return "Please select a valid month (1-12)";
    if (!Number.isInteger(year) || year < 1000 || year > 9999) return "Please select a valid four-digit year";
    return "";
  };

  const handleProcessPayroll = async () => {
    if (processing) return;
    const validationError = validateProcessInput();
    if (validationError) {
      setProcessMessage({ type: "error", text: validationError });
      return;
    }
    if (!window.confirm(`Process payroll for ${MONTHS.find((m) => m.value === month)?.label} ${year}?`)) return;

    setProcessing(true);
    setProcessMessage(null);
    setProcessResult(null);
    try {
      const res = await processPayroll({
        organizationId: orgId,
        payrollMonth: month,
        payrollYear: year,
        processedBy: getLoggedInUserName(),
      });
      const result = res.data || {};
      const errors = Array.isArray(result.errors) ? result.errors : [];
      setProcessResult(result);

      if (errors.length > 0) {
        setProcessMessage({
          type: "error",
          text: "Payroll processing completed with errors.",
        });
        notifyError("Payroll processing completed with errors.");
      } else {
        notifySuccess(res.responseMessage || "Payroll processed successfully");
        refreshHistory();
      }
    } catch (err) {
      // httpService throws for any responseCode other than "0000"
      const detail = typeof err.data === "string" && err.data ? err.data : err.message;
      if (err.code === "9999") {
        const text = detail || "Payroll processing failed";
        setProcessMessage({ type: "error", text });
        notifyError(text);
        refreshHistory();
      } else {
        const text = err.message || "Payroll processing failed";
        setProcessMessage({ type: "error", text });
        notifyError(text);
      }
    } finally {
      setProcessing(false);
    }
  };

  const openPayModal = (target) => {
    setPayTarget(target);
    setPayAccountId("");
    setPayError("");
  };

  const closePayModal = () => {
    if (paying) return;
    setPayTarget(null);
  };

  const generatedSlips = slips.filter((s) => s.status === "GENERATED");
  const payAmount = payTarget?.type === "SINGLE"
    ? payTarget.slip.netSalary || 0
    : generatedSlips.reduce((sum, s) => sum + (s.netSalary || 0), 0);
  const payAccount = accounts.find((a) => String(a.id) === String(payAccountId));

  const handleConfirmPayment = async () => {
    if (paying || !payTarget) return;
    if (!orgId) return setPayError("Please select an organization");
    if (!payAccountId) return setPayError("Please select an account to pay from");
    const paidBy = getLoggedInUserName();
    if (!paidBy) return setPayError("Unable to determine the logged-in user. Please log in again.");
    if (payTarget.type === "ALL") {
      if (!Number.isInteger(month) || month < 1 || month > 12) return setPayError("Please select a valid month (1-12)");
      if (!Number.isInteger(year) || year < 1000 || year > 9999) return setPayError("Please select a valid four-digit year");
    }

    setPaying(true);
    setPayError("");
    try {
      let res;
      if (payTarget.type === "SINGLE") {
        res = await markSlipPaid(payTarget.slip.id, payAccountId, paidBy);
        notifySuccess(`Salary paid to ${res.data?.salarySlip?.employeeName || payTarget.slip.employeeName}`);
      } else {
        res = await markAllSlipsPaid(orgId, month, year, payAccountId, paidBy);
        const d = res.data || {};
        notifySuccess(`Paid ${d.paidCount} of ${d.totalSlips} slips (Rs ${formatCurrency(d.totalAmountPaid)})`);
      }
      setLastBalance({ accountId: payAccountId, balance: res.data?.orgAccountBalance });
      setPayTarget(null);
      fetchSlips();
      fetchAccounts();
      refreshHistory();
    } catch (err) {
      // httpService throws for any responseCode other than "0000"
      const detail = typeof err.data === "string" && err.data ? err.data : err.message;
      if (err.code === "0002") {
        setPayError(detail || "Payment could not be completed");
      } else if (err.code === "0001") {
        setPayError(detail || "Salary slip not found");
        fetchSlips();
      } else {
        setPayError(detail || "Payment failed");
        notifyError(detail || "Payment failed");
        if (err.code === "9999") {
          fetchSlips();
          fetchAccounts();
        }
      }
    } finally {
      setPaying(false);
    }
  };

  const handleCancelPayroll = async (payroll) => {
    if (!window.confirm("Cancel this payroll run? All generated slips will be cancelled.")) return;
    try {
      setLoading(true);
      await cancelPayroll(payroll.id);
      notifySuccess("Payroll cancelled");
      fetchHistory();
    } catch (err) {
      notifyError(err.message || "Cancel failed");
    } finally {
      setLoading(false);
    }
  };

  const handleCancelSalarySlip = async (slip) => {
    if (!window.confirm(`Cancel salary slip for ${slip.employeeName || "this employee"}?`)) return;

    setCancellingSlipId(slip.id);
    setSlipCancellationError("");
    try {
      await cancelSalarySlip(slip.id);
      let updatedSlip = null;
      try {
        const slipRes = await getSalarySlipById(slip.id);
        updatedSlip =
          slipRes.data?.salarySlip ||
          slipRes.data?.slip ||
          slipRes.data ||
          null;
      } catch (_) {
        updatedSlip = { ...slip, status: "CANCELLED" };
      }

      setSlips((current) =>
        current.map((item) =>
          String(item.id) === String(slip.id)
            ? updatedSlip && typeof updatedSlip === "object"
              ? updatedSlip
              : { ...item, status: "CANCELLED" }
            : item
        )
      );
      notifySuccess("Salary slip cancelled");
    } catch (err) {
      const detail =
        (typeof err.data === "string" && err.data) ||
        err.data?.message ||
        err.data?.responseMessage ||
        err.message ||
        "Failed to cancel salary slip";
      setSlipCancellationError(detail);
      notifyError(detail);
    } finally {
      setCancellingSlipId(null);
    }
  };

  // Statistics from slips
  const slipStats = {
    total: slips.length,
    generated: slips.filter((s) => s.status === "GENERATED").length,
    paid: slips.filter((s) => s.status === "PAID").length,
    totalNet: slips.reduce((sum, s) => sum + (s.netSalary || 0), 0),
  };

  const selectStyle = {
    appearance: "none",
    WebkitAppearance: "none",
    MozAppearance: "none",
    background: "#fff",
    border: "1px solid #e2e8f0",
    borderRadius: "8px",
    padding: "8px 34px 8px 12px",
    fontSize: "14px",
    fontWeight: 600,
    color: "#334155",
    cursor: "pointer",
    outline: "none",
    minWidth: "120px",
  };

  const selectField = (label, value, onChange, options) => (
    <div>
      <span style={{ display: "block", fontSize: "11px", fontWeight: 700, letterSpacing: "0.05em", textTransform: "uppercase", color: "#94a3b8", marginBottom: "4px" }}>
        {label}
      </span>
      <div style={{ position: "relative" }}>
        <select value={value} onChange={onChange} style={selectStyle}>
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <FaChevronDown style={{ position: "absolute", right: "12px", top: "50%", transform: "translateY(-50%)", fontSize: "10px", color: "#6366f1", pointerEvents: "none" }} />
      </div>
    </div>
  );

  return (
    <div className="pt-8 pb-4 px-4">
      {/* Header */}
      <div
        className="flex flex-wrap items-center justify-between mb-6"
        style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: "12px", padding: "16px 20px", boxShadow: "0 1px 3px rgba(15,23,42,0.06)", gap: "16px" }}
      >
        <div className="flex items-center" style={{ gap: "14px" }}>
          <div
            className="flex items-center justify-center"
            style={{ width: "48px", height: "48px", borderRadius: "12px", background: "#6366f1", color: "#fff", fontSize: "20px", boxShadow: "0 4px 10px rgba(99,102,241,0.35)" }}
          >
            <FaMoneyCheckAlt />
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: "20px", fontWeight: 700, color: "#1e293b", lineHeight: 1.2 }}>Payroll Management</h2>
            <p style={{ margin: "2px 0 0", fontSize: "13px", color: "#64748b" }}>
              Process payroll, pay salary slips and review payroll history
            </p>
          </div>
        </div>
        <div
          className="flex items-end"
          style={{ gap: "12px", background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "10px 14px" }}
        >
          <FaCalendarAlt style={{ color: "#6366f1", fontSize: "16px", marginBottom: "11px" }} />
          {selectField("Month", month, (e) => setMonth(Number(e.target.value)), MONTHS)}
          {selectField(
            "Year",
            year,
            (e) => setYear(Number(e.target.value)),
            Array.from({ length: 5 }, (_, i) => {
              const y = now.getFullYear() - 1 + i;
              return { value: y, label: y };
            })
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 mb-6 border-b">
        {[
          { key: "PROCESS", label: "Process Payroll", icon: FaPlay },
          { key: "SLIPS", label: "Salary Slips", icon: FaMoneyCheckAlt },
          { key: "HISTORY", label: "Payroll History", icon: FaHistory },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`flex items-center gap-2 px-4 py-2 text-sm font-bold transition-all border-b-2 ${
              tab === t.key ? "border-indigo-500 text-indigo-500" : "border-transparent text-blueGray-400 hover:text-blueGray-600"
            }`}
          >
            <t.icon /> {t.label}
          </button>
        ))}
      </div>

      {/* PROCESS TAB */}
      {tab === "PROCESS" && (
        <>
          <div className="bg-white rounded-xl shadow border border-gray-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-200 flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-base font-bold text-gray-700 uppercase flex items-center">
                <FaPlay className="mr-2" style={{ color: "#6366f1", fontSize: "14px" }} />
                Process Payroll
              </h3>
              <span className="text-xs font-bold px-3 py-1 rounded-full bg-indigo-50 text-indigo-600 border border-indigo-100">
                {MONTHS.find((m) => m.value === month)?.label} {year}
              </span>
            </div>
            <div className="p-6">
              <p className="text-sm mb-4" style={{ color: "#475569" }}>
                Generate salary slips for all active employees for{" "}
                <span className="font-bold">{MONTHS.find((m) => m.value === month)?.label} {year}</span>.
                Basic salary, allowances, deductions and amendments are calculated automatically.
              </p>
              <div className="bg-gray-50 rounded-lg p-4 border border-gray-200 mb-6">
                <h4 className="text-sm font-bold text-gray-700 mb-2 flex items-center">
                  <FaInfoCircle className="mr-2" style={{ fontSize: "14px", color: "#f59e0b" }} />
                  Good to know
                </h4>
                <ul className="text-xs space-y-1 list-disc pl-5" style={{ color: "#475569" }}>
                  <li>Salary slips and salary expense/payable journal entries are created.</li>
                  <li>Salaries are not marked as paid and no money is deducted from any account. Payment is a separate step on the Salary Slips tab.</li>
                  <li>Employees who already have a slip for this month are skipped.</li>
                </ul>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleProcessPayroll}
                  disabled={processing}
                  className="bg-indigo-500 text-white font-bold uppercase text-xs px-6 py-2 rounded shadow-sm hover:shadow-lg outline-none focus:outline-none ease-linear transition-all duration-150 inline-flex items-center disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <FaPlay className="mr-2" style={{ fontSize: "11px" }} />
                  {processing ? "Processing..." : "Process Payroll"}
                </button>
              </div>
            </div>
          </div>

          {processMessage && (
            <div
              className="mt-4 rounded-lg px-4 py-3 text-sm font-semibold"
              style={processMessage.type === "warning" ? ALERT_STYLES.warning : ALERT_STYLES.error}
            >
              {processMessage.text}
            </div>
          )}

          {processResult && (
            <div className="mt-4 bg-white rounded-xl shadow border border-gray-200 p-6">
              <h4 className="text-base font-bold text-gray-700 uppercase mb-4">
                Payroll Processing Summary
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-gray-50 rounded-lg border border-gray-200 px-4 py-3">
                  <p className="text-xs text-gray-500 font-semibold">New Salary Slips Generated</p>
                  <p className="text-lg font-bold text-gray-800">
                    {processResult.newSalarySlipsGenerated ??
                      processResult.payroll?.totalEmployees ??
                      0}
                  </p>
                </div>
                <div className="bg-gray-50 rounded-lg border border-gray-200 px-4 py-3">
                  <p className="text-xs text-gray-500 font-semibold">Active Employees Skipped</p>
                  <p className="text-lg font-bold text-gray-800">
                    {processResult.employeesSkipped ?? 0}
                  </p>
                </div>
              </div>

              {Array.isArray(processResult.errors) && processResult.errors.length > 0 && (
                <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4">
                  <p className="text-sm font-bold text-red-700 mb-2">Processing Errors</p>
                  <ul className="list-disc pl-5 space-y-1 text-sm text-red-700">
                    {processResult.errors.map((error, index) => (
                      <li key={index}>
                        {typeof error === "string"
                          ? error
                          : error?.message || error?.error || JSON.stringify(error)}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {processResult?.payroll &&
            (!Array.isArray(processResult.errors) ||
              processResult.errors.length === 0) && (
            <div className="mt-4 bg-white rounded-xl shadow border border-gray-200 p-6">
              <h4 className="text-base font-bold text-gray-700 uppercase mb-4 flex items-center">
                <FaMoneyCheckAlt className="mr-2" style={{ color: "#10b981", fontSize: "14px" }} />
                Payroll Summary — {MONTHS.find((m) => m.value === processResult.payroll.payrollMonth)?.label} {processResult.payroll.payrollYear}
                <StatusBadge status={processResult.payroll.status} className="ml-3" />
              </h4>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-4">
                {[
                  { label: "New Slips Generated", val: processResult.payroll.totalEmployees },
                  { label: "Total Basic Salary", val: `Rs ${formatCurrency(processResult.payroll.totalBasicSalary)}` },
                  { label: "Total Allowances", val: `Rs ${formatCurrency(processResult.payroll.totalAllowances)}` },
                  { label: "Total Deductions", val: `Rs ${formatCurrency(processResult.payroll.totalDeductions)}` },
                  { label: "Total Amendments", val: `Rs ${formatCurrency(processResult.payroll.totalAmendments)}` },
                  { label: "Total Net Salary", val: `Rs ${formatCurrency(processResult.payroll.totalNetSalary)}` },
                ].map((s) => (
                  <div key={s.label} className="bg-gray-50 rounded-lg border border-gray-200 px-4 py-3">
                    <p className="text-xs text-gray-500 font-semibold">{s.label}</p>
                    <p className="text-lg font-bold text-gray-800">{s.val}</p>
                  </div>
                ))}
              </div>
              <p className="text-xs text-blueGray-400 mb-4">
                Processed by {processResult.payroll.processedBy || "—"}
                {processResult.payroll.processedDate ? ` on ${new Date(processResult.payroll.processedDate).toLocaleString()}` : ""}
              </p>

              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="bg-blueGray-50 text-blueGray-500 text-xs uppercase font-bold">
                      <th className="px-4 py-3 text-left">Employee</th>
                      <th className="px-4 py-3 text-left">Code</th>
                      <th className="px-4 py-3 text-right">Basic</th>
                      <th className="px-4 py-3 text-right">Allowances</th>
                      <th className="px-4 py-3 text-right">Deductions</th>
                      <th className="px-4 py-3 text-right">Amendments</th>
                      <th className="px-4 py-3 text-right">Gross</th>
                      <th className="px-4 py-3 text-right">Net</th>
                      <th className="px-4 py-3 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(processResult.salarySlips || []).length === 0 && (
                      <tr>
                        <td colSpan="9" className="text-center py-6 text-blueGray-400">No new salary slips were generated</td>
                      </tr>
                    )}
                    {(processResult.salarySlips || []).map((s) => (
                      <tr key={s.id} className="border-t">
                        <td className="px-4 py-3 text-sm font-semibold">{s.employeeName || "—"}</td>
                        <td className="px-4 py-3 text-sm">{s.employeeCode || "—"}</td>
                        <td className="px-4 py-3 text-sm text-right">Rs {formatCurrency(s.basicSalary)}</td>
                        <td className="px-4 py-3 text-sm text-right text-emerald-600">+ Rs {formatCurrency(s.totalAllowances)}</td>
                        <td className="px-4 py-3 text-sm text-right text-red-500">- Rs {formatCurrency(s.totalDeductions)}</td>
                        <td className="px-4 py-3 text-sm text-right">Rs {formatCurrency(s.totalAmendments)}</td>
                        <td className="px-4 py-3 text-sm text-right">Rs {formatCurrency(s.grossSalary)}</td>
                        <td className="px-4 py-3 text-sm text-right font-bold">Rs {formatCurrency(s.netSalary)}</td>
                        <td className="px-4 py-3 text-center">
                          <StatusBadge status={s.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* SLIPS TAB */}
      {tab === "SLIPS" && (
        <>
          {/* Slip Stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            {[
              { label: "Total Slips", val: slipStats.total, color: "bg-blueGray-500" },
              { label: "Generated", val: slipStats.generated, color: "bg-amber-500" },
              { label: "Paid", val: slipStats.paid, color: "bg-emerald-500" },
              { label: "Total Net Salary", val: `Rs ${formatCurrency(slipStats.totalNet)}`, color: "bg-indigo-500" },
            ].map((s) => (
              <div key={s.label} className="bg-white rounded-lg shadow px-4 py-3">
                <p className="text-xs text-blueGray-400 font-semibold">{s.label}</p>
                <p className="text-lg font-bold text-blueGray-700">{s.val}</p>
              </div>
            ))}
          </div>

          {/* Pay All */}
          {slipStats.generated > 0 && (
            <div className="mb-4 flex justify-end">
              <button onClick={() => openPayModal({ type: "ALL" })} className="bg-emerald-500 text-white font-bold text-xs px-4 py-2 rounded shadow">
                <FaCheckDouble className="inline mr-1" /> Pay All Generated Slips
              </button>
            </div>
          )}

          {lastBalance && (
            <div className="mb-4 rounded-lg px-4 py-3 text-sm font-semibold" style={ALERT_STYLES.success}>
              Last payment made from {accounts.find((a) => String(a.id) === String(lastBalance.accountId))?.name || `account #${lastBalance.accountId}`}.
              Remaining balance: Rs {formatCurrency(lastBalance.balance)}
            </div>
          )}

          {slipCancellationError && (
            <div className="mb-4 rounded-lg px-4 py-3 text-sm font-semibold" style={ALERT_STYLES.error}>
              {slipCancellationError}
            </div>
          )}

          {/* Slips Table */}
          <div className="bg-white rounded-lg shadow overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-blueGray-50 text-blueGray-500 text-xs uppercase font-bold">
                    <th className="px-4 py-3 text-left">#</th>
                    <th className="px-4 py-3 text-left">Employee</th>
                    <th className="px-4 py-3 text-right">Basic</th>
                    <th className="px-4 py-3 text-right">Allowances</th>
                    <th className="px-4 py-3 text-right">Deductions</th>
                    <th className="px-4 py-3 text-right">Net Salary</th>
                    <th className="px-4 py-3 text-center">Status</th>
                    <th className="px-4 py-3 text-center">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {slips.length === 0 && (
                    <tr>
                      <td colSpan="8" className="text-center py-8 text-blueGray-400">
                        No salary slips for this period. Process payroll first.
                      </td>
                    </tr>
                  )}
                  {slips.map((s, i) => (
                    <tr key={s.id} className="border-t hover:bg-blueGray-50 transition-colors">
                      <td className="px-4 py-3 text-sm">{i + 1}</td>
                      <td className="px-4 py-3 text-sm font-semibold">{s.employeeName || "—"}</td>
                      <td className="px-4 py-3 text-sm text-right">Rs {formatCurrency(s.basicSalary)}</td>
                      <td className="px-4 py-3 text-sm text-right text-emerald-600">+ Rs {formatCurrency(s.totalAllowances)}</td>
                      <td className="px-4 py-3 text-sm text-right text-red-500">- Rs {formatCurrency(s.totalDeductions)}</td>
                      <td className="px-4 py-3 text-sm text-right font-bold">Rs {formatCurrency(s.netSalary)}</td>
                      <td className="px-4 py-3 text-center">
                        <StatusBadge status={s.status} />
                      </td>
                      <td className="px-4 py-3 text-center">
                        <div className="flex justify-center gap-2">
                          <button onClick={() => setSelectedSlip(s)} className="text-blue-500 hover:text-blue-700" title="View">
                            <FaEye />
                          </button>
                          {s.status === "GENERATED" && (
                            <>
                              <button onClick={() => openPayModal({ type: "SINGLE", slip: s })} className="text-emerald-500 hover:text-emerald-700" title="Pay Salary">
                                <FaMoneyCheckAlt />
                              </button>
                              <button
                                onClick={() => handleCancelSalarySlip(s)}
                                disabled={cancellingSlipId === s.id}
                                className="text-red-500 hover:text-red-700 disabled:opacity-50"
                                title="Cancel Salary Slip"
                              >
                                <FaBan />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Payment Modal */}
          {payTarget && (
            <div className="payback-modal-position">
              <div
                className="bg-white rounded-xl shadow-xl border border-gray-200 w-full overflow-y-auto"
                style={{ maxHeight: "80vh" }}
              >
                {/* Header */}
                <div className="flex justify-between items-center px-6 py-4 border-b border-gray-200">
                  <h2 className="text-base font-bold text-gray-700 uppercase flex items-center">
                    <FaMoneyCheckAlt className="mr-2" style={{ color: "#10b981" }} />
                    {payTarget.type === "SINGLE" ? "Pay Salary" : "Pay All Generated Slips"}
                  </h2>
                  <button
                    onClick={closePayModal}
                    disabled={paying}
                    className="text-gray-400 hover:text-red-500 transition-colors"
                  >
                    <RxCross2 className="w-5 h-5" />
                  </button>
                </div>

                {/* Body */}
                <div className="p-6">
                  <div className="space-y-4">
                    <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
                      <h3 className="text-sm font-bold text-gray-700 mb-4 flex items-center border-b border-gray-200 pb-2">
                        <FaCalendarAlt className="mr-2" style={{ fontSize: "14px", color: "#6366f1" }} />
                        Salary Details
                      </h3>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {payTarget.type === "SINGLE" ? (
                          <>
                            <div>
                              <label className="block text-xs font-medium text-gray-700 mb-1">Employee</label>
                              <p className="text-sm font-bold text-gray-800">{payTarget.slip.employeeName || "—"}</p>
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-gray-700 mb-1">Period</label>
                              <p className="text-sm font-bold text-gray-800">
                                {MONTHS.find((m) => m.value === payTarget.slip.salaryMonth)?.label} {payTarget.slip.salaryYear}
                              </p>
                            </div>
                          </>
                        ) : (
                          <>
                            <div>
                              <label className="block text-xs font-medium text-gray-700 mb-1">Period</label>
                              <p className="text-sm font-bold text-gray-800">
                                {MONTHS.find((m) => m.value === month)?.label} {year}
                              </p>
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-gray-700 mb-1">Slips to Pay</label>
                              <p className="text-sm font-bold text-gray-800">{generatedSlips.length} of {slips.length}</p>
                            </div>
                          </>
                        )}
                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-1">Amount</label>
                          <p className="text-sm font-bold text-emerald-600">Rs {formatCurrency(payAmount)}</p>
                        </div>
                      </div>
                    </div>

                    <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
                      <h3 className="text-sm font-bold text-gray-700 mb-4 flex items-center border-b border-gray-200 pb-2">
                        <FaCreditCard className="mr-2" style={{ fontSize: "14px", color: "#10b981" }} />
                        Payment Details
                      </h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-1">Pay From Account</label>
                          <select
                            value={payAccountId}
                            onChange={(e) => setPayAccountId(e.target.value)}
                            disabled={paying}
                            className="w-full p-2 border rounded-lg text-sm"
                          >
                            <option value="">Select Account</option>
                            {accounts.map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.name}{a.bankName ? ` - ${a.bankName}` : ""} (Rs {formatCurrency(a.totalAmount)})
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-1">Paid By</label>
                          <input
                            type="text"
                            value={getLoggedInUserName()}
                            readOnly
                            className="w-full p-2 border rounded-lg text-sm bg-gray-100"
                          />
                        </div>
                      </div>
                      <p className="text-xs text-gray-500 mt-3">
                        {payAccount
                          ? `Rs ${formatCurrency(payAmount)} will be deducted from ${payAccount.name} and accounting entries will be recorded.`
                          : "Select the account the salary will be paid from."}
                      </p>
                    </div>

                    {payError && (
                      <div className="rounded-lg px-4 py-3 text-sm font-semibold" style={ALERT_STYLES.error}>{payError}</div>
                    )}
                  </div>

                  {/* Footer */}
                  <div className="flex justify-end mt-6 pt-4 border-t border-gray-200">
                    <button
                      type="button"
                      onClick={closePayModal}
                      disabled={paying}
                      className="bg-gray-100 text-gray-700 font-bold uppercase text-xs px-5 py-2 rounded shadow-sm hover:shadow-md hover:bg-gray-200 transition-all mr-3 inline-flex items-center disabled:opacity-50"
                    >
                      <RxCross2 className="mr-1" />
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmPayment}
                      disabled={paying}
                      className="bg-emerald-500 text-white font-bold uppercase text-xs px-5 py-2 rounded shadow-sm hover:shadow-lg outline-none focus:outline-none ease-linear transition-all duration-150 inline-flex items-center disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <FaMoneyCheckAlt className="mr-2" style={{ color: "white" }} />
                      {paying ? "Paying..." : "Confirm Payment"}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Slip Detail Modal */}
          {selectedSlip && (
            <div className="payback-modal-position">
              <div className="bg-white rounded-xl shadow-xl border border-gray-200 w-full overflow-y-auto" style={{ maxHeight: "80vh" }}>
                <div className="flex justify-between items-center px-6 py-4 border-b border-gray-200">
                  <h2 className="text-base font-bold text-gray-700 uppercase flex items-center">
                    <FaEye className="mr-2" style={{ color: "#6366f1" }} />
                    Salary Slip Details
                  </h2>
                  <button onClick={() => setSelectedSlip(null)} className="text-gray-400 hover:text-red-500 transition-colors">
                    <RxCross2 className="w-5 h-5" />
                  </button>
                </div>
                <div className="p-6">
                  <div className="space-y-3 text-sm">
                    <div className="flex justify-between"><span className="text-blueGray-400">Employee</span><span className="font-bold">{selectedSlip.employeeName}</span></div>
                    <div className="flex justify-between"><span className="text-blueGray-400">Period</span><span className="font-bold">{MONTHS.find((m) => m.value === selectedSlip.salaryMonth)?.label} {selectedSlip.salaryYear}</span></div>
                    <hr />
                    <div className="flex justify-between"><span className="text-blueGray-400">Basic Salary</span><span>Rs {formatCurrency(selectedSlip.basicSalary)}</span></div>
                    <div className="flex justify-between text-emerald-600"><span>Total Allowances</span><span>+ Rs {formatCurrency(selectedSlip.totalAllowances)}</span></div>
                    <div className="flex justify-between text-red-500"><span>Total Deductions</span><span>- Rs {formatCurrency(selectedSlip.totalDeductions)}</span></div>
                    <hr />
                    <div className="flex justify-between text-lg font-bold"><span>Net Salary</span><span>Rs {formatCurrency(selectedSlip.netSalary)}</span></div>
                    <div className="flex justify-between"><span className="text-blueGray-400">Status</span>
                      <StatusBadge status={selectedSlip.status} />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* HISTORY TAB */}
      {tab === "HISTORY" && (
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-blueGray-50 text-blueGray-500 text-xs uppercase font-bold">
                  <th className="px-4 py-3 text-left">#</th>
                  <th className="px-4 py-3 text-left">Period</th>
                  <th className="px-4 py-3 text-right">Total Employees</th>
                  <th className="px-4 py-3 text-right">Total Amount</th>
                  <th className="px-4 py-3 text-center">Status</th>
                  <th className="px-4 py-3 text-left">Processed Date</th>
                  <th className="px-4 py-3 text-center">Action</th>
                </tr>
              </thead>
              <tbody>
                {history.length === 0 && (
                  <tr>
                    <td colSpan="7" className="text-center py-8 text-blueGray-400">No payroll history found</td>
                  </tr>
                )}
                {history.map((h, i) => (
                  <tr key={h.id} className="border-t hover:bg-blueGray-50 transition-colors">
                    <td className="px-4 py-3 text-sm">{histPage * 10 + i + 1}</td>
                    <td className="px-4 py-3 text-sm font-semibold">
                      {MONTHS.find((m) => m.value === (h.payrollMonth ?? h.month))?.label} {h.payrollYear ?? h.year}
                    </td>
                    <td className="px-4 py-3 text-sm text-right">{h.totalEmployees || "—"}</td>
                    <td className="px-4 py-3 text-sm text-right font-bold">Rs {formatCurrency(h.totalNetSalary ?? h.totalAmount)}</td>
                    <td className="px-4 py-3 text-center">
                      <StatusBadge status={h.status} />
                    </td>
                    <td className="px-4 py-3 text-sm">{h.processedDate || h.createdDate ? new Date(h.processedDate || h.createdDate).toLocaleDateString() : "—"}</td>
                    <td className="px-4 py-3 text-center">
                      {(h.status === "COMPLETED" || h.status === "PROCESSING") && (
                        <button onClick={() => handleCancelPayroll(h)} className="text-red-500 hover:text-red-700" title="Cancel">
                          <FaBan />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* Simple pagination */}
          {histTotal > 10 && (
            <div className="flex justify-center gap-2 py-3">
              <button disabled={histPage === 0} onClick={() => setHistPage((p) => p - 1)} className="px-3 py-1 rounded text-sm border disabled:opacity-50">Prev</button>
              <span className="px-3 py-1 text-sm text-blueGray-500">Page {histPage + 1}</span>
              <button disabled={(histPage + 1) * 10 >= histTotal} onClick={() => setHistPage((p) => p + 1)} className="px-3 py-1 rounded text-sm border disabled:opacity-50">Next</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
