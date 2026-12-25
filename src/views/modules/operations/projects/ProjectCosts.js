import React, { useContext, useEffect, useState } from "react";
import { useHistory, useParams } from "react-router-dom";
import { MainContext } from "context/MainContext";
import httpService from "utility/httpService";
import DynamicTableComponent from "components/table/DynamicTableComponent";
import {
  FaArrowLeft,
  FaBuilding,
  FaCalendarAlt,
  FaCheckCircle,
  FaClock,
  FaCreditCard,
  FaEye,
  FaFileInvoiceDollar,
  FaMoneyBillWave,
  FaPlus,
  FaReceipt,
  FaTimesCircle,
  FaUniversity,
  FaUserTie,
} from "react-icons/fa";

const CATEGORIES = [
  { value: "REGISTRATION", label: "Registration" },
  { value: "CONSTRUCTION", label: "Construction" },
  { value: "ADDITIONAL", label: "Additional" },
];
const emptyCost = {
  title: "",
  description: "",
  category: "REGISTRATION",
  payeeName: "",
  totalAmount: "",
  referenceNumber: "",
  costDate: new Date().toISOString().slice(0, 10),
};

const getOrganizationId = () =>
  JSON.parse(localStorage.getItem("organization") || "{}").organizationId;

const labelFor = (items, value) =>
  items.find((item) => item.value === value)?.label || value;

export default function ProjectCosts() {
  const { projectId } = useParams();
  const history = useHistory();
  const { loading, setLoading, notifyError, notifySuccess } =
    useContext(MainContext);
  const organizationId = getOrganizationId();
  const [summary, setSummary] = useState(null);
  const [costAllocationPreview, setCostAllocationPreview] = useState(null);
  const [costs, setCosts] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [sortDir, setSortDir] = useState("desc");
  const [form, setForm] = useState(emptyCost);
  const [selectedCost, setSelectedCost] = useState(null);
  const [payment, setPayment] = useState({
    organizationAccountId: "",
    amount: "",
    paymentDate: new Date().toISOString().slice(0, 10),
    paymentMethod: "BANK_TRANSFER",
    referenceNumber: "",
    remarks: "",
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [listResponse, summaryResponse] = await Promise.all([
        httpService.get(
          `/project-cost/project/${projectId}?organizationId=${organizationId}&page=${page}&size=${pageSize}&sortBy=costDate&sortDir=${sortDir}`,
        ),
        httpService.get(
          `/project-cost/project/${projectId}/summary?organizationId=${organizationId}`,
        ),
      ]);
      const pageData = listResponse.data || {};
      setCosts(pageData.content || pageData || []);
      setTotalPages(pageData.totalPages || 0);
      setTotalElements(pageData.totalElements || 0);
      setSummary(summaryResponse.data || {});
    } catch (error) {
      notifyError(error.message, error.data, 4000);
    } finally {
      setLoading(false);
    }

    try {
      const allocationResponse = await httpService.get(
        `/project/cost-allocation-preview/${projectId}/${organizationId}`,
      );
      setCostAllocationPreview(allocationResponse.data || null);
    } catch (error) {
      setCostAllocationPreview(null);
      notifyError(error.message, error.data, 4000);
    }
  };

  useEffect(() => {
    const loadOptions = async () => {
      try {
        const accountResponse = await httpService.get(
          `/organizationAccount/getAccountByOrgId/${organizationId}`,
        );
        setAccounts(accountResponse.data || []);
      } catch (error) {
        notifyError(error.message, error.data, 4000);
      }
    };
    loadOptions();
  }, [organizationId]);

  useEffect(() => {
    loadData();
  }, [projectId, page, pageSize, sortDir]);

  const updateForm = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const validateForm = () => {
    const total = Number(form.totalAmount);
    if (!form.title || !form.category || !form.payeeName || total <= 0) {
      return "Title, category, payee name, and a positive total amount are required.";
    }
    return null;
  };

  const createCost = async (event) => {
    event.preventDefault();
    const validationError = validateForm();
    if (validationError) return notifyError(validationError, 4000);
    const payload = {
      organizationId,
      projectId: Number(projectId),
      title: form.title,
      description: form.description,
      category: form.category,
      payeeName: form.payeeName,
      totalAmount: Number(form.totalAmount),
      referenceNumber: form.referenceNumber || null,
      costDate: form.costDate,
      expenseTypeId: null,
      vendorId: null,
      supportingDocumentPath: null,
    };
    setLoading(true);
    try {
      await httpService.post("/project-cost/add", payload);
      notifySuccess("Project cost created successfully.", 4000);
      setForm(emptyCost);
      await loadData();
    } catch (error) {
      notifyError(error.message, error.data, 4000);
    } finally {
      setLoading(false);
    }
  };

  const openDetails = async (id) => {
    try {
      const response = await httpService.get(
        `/project-cost/${id}?organizationId=${organizationId}`,
      );
      setSelectedCost(response.data);
    } catch (error) {
      notifyError(error.message, error.data, 4000);
    }
  };

  const submitPayment = async (event) => {
    event.preventDefault();
    if (
      !selectedCost ||
      Number(payment.amount) <= 0 ||
      !payment.organizationAccountId
    ) {
      return notifyError(
        "A positive payment amount and organization account are required.",
        4000,
      );
    }
    try {
      await httpService.post(`/project-cost/${selectedCost.id}/payment`, {
        ...payment,
        organizationId,
        organizationAccountId: Number(payment.organizationAccountId),
        amount: Number(payment.amount),
      });
      notifySuccess("Payment recorded successfully.", 4000);
      setPayment({ ...payment, amount: "" });
      await openDetails(selectedCost.id);
      await loadData();
    } catch (error) {
      notifyError(error.message, error.data, 4000);
    }
  };

  const cancelCost = async () => {
    if (
      !selectedCost ||
      !["POSTED", "PARTIALLY_PAID"].includes(selectedCost.status)
    ) {
      return;
    }
    const reason = window.prompt("Reason for cancellation");
    if (!reason) return;
    try {
      await httpService.post(`/project-cost/${selectedCost.id}/cancel`, {
        organizationId,
        reason,
      });
      notifySuccess("Project cost cancelled successfully.", 4000);
      setSelectedCost(null);
      await loadData();
    } catch (error) {
      notifyError(error.message, error.data, 4000);
    }
  };

  const updatePayment = (event) =>
    setPayment((current) => ({
      ...current,
      [event.target.name]: event.target.value,
    }));

  const statusStyles = {
    POSTED: "bg-blue-100 text-blue-700",
    PARTIALLY_PAID: "bg-amber-100 text-amber-700",
    PAID: "bg-emerald-100 text-emerald-700",
    CANCELLED: "bg-red-100 text-red-700",
  };

  const statusIcon = (status) => {
    if (status === "PAID") return <FaCheckCircle />;
    if (status === "CANCELLED") return <FaTimesCircle />;
    return <FaReceipt />;
  };

  const tableColumns = [
    { header: "Date", field: "costDate" },
    {
      header: "Cost",
      field: "title",
      render: (value, cost) => (
        <div>
          <div className="font-semibold text-slate-700">{value}</div>
          <div className="text-xs text-slate-400">
            {cost.payeeName || "Liability entry"}
          </div>
        </div>
      ),
    },
    {
      header: "Category",
      field: "category",
      render: (value) => (
        <span className="inline-flex items-center rounded-full bg-indigo-100 px-2.5 py-1 text-xs font-semibold text-indigo-700">
          {labelFor(CATEGORIES, value)}
        </span>
      ),
    },
    {
      header: "Vendor / Payee",
      field: "payeeName",
      render: (value, cost) => (
        <div className="flex items-center text-slate-600">
          <FaUserTie className="mr-2 text-slate-400" />
          {cost.vendorName || value || "-"}
        </div>
      ),
    },
    { header: "Total Amount", field: "totalAmount" },
    { header: "Paid Amount", field: "paidAmount" },
    { header: "Pending Amount", field: "pendingAmount" },
    {
      header: "Status",
      field: "status",
      render: (value) => (
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
            statusStyles[value] || "bg-gray-100 text-gray-700"
          }`}
        >
          {statusIcon(value)} {value}
        </span>
      ),
    },
  ];

  const actions = [
    {
      icon: FaMoneyBillWave,
      onClick: (cost) => openDetails(cost.id),
      title: "Pay Cost",
      className: "text-emerald-600",
      condition: (cost) =>
        ["POSTED", "PARTIALLY_PAID"].includes(cost.status),
    },
    {
      icon: FaEye,
      onClick: (cost) => openDetails(cost.id),
      title: "Payment Details",
      className: "text-indigo-600",
    },
  ];

  return (
    <div className="relative flex flex-col min-w-0 break-words w-full mb-6">
      <div className="mb-4 py-4 flex items-center justify-between">
        <h6 className="text-blueGray-700 text-lg font-bold uppercase flex items-center">
          <button
            onClick={() => history.goBack()}
            className="mr-3"
            type="button"
          >
            <FaArrowLeft className="text-xl text-slate-500" />
          </button>
          <FaFileInvoiceDollar className="mr-2 text-indigo-500" />
          Project Costs
        </h6>
        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
          Project #{projectId}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
        {[
          [
            "Purchasing",
            summary?.purchasingAmount,
            <FaUniversity />,
            "border-blue-200 bg-blue-50 text-blue-700",
            "text-blue-600",
          ],
          [
            "Registration",
            summary?.registrationAmount,
            <FaFileInvoiceDollar />,
            "border-violet-200 bg-violet-50 text-violet-700",
            "text-violet-600",
          ],
          [
            "Construction",
            summary?.constructionAmount,
            <FaBuilding />,
            "border-amber-200 bg-amber-50 text-amber-700",
            "text-amber-600",
          ],
          [
            "Additional",
            summary?.additionalAmount,
            <FaPlus />,
            "border-pink-200 bg-pink-50 text-pink-700",
            "text-pink-600",
          ],
          [
            "Total project cost",
            summary?.totalProjectCost,
            <FaMoneyBillWave />,
            "border-indigo-200 bg-indigo-50 text-indigo-700",
            "text-indigo-600",
          ],
          [
            "Paid",
            summary?.totalPaidProjectCosts,
            <FaCheckCircle />,
            "border-emerald-200 bg-emerald-50 text-emerald-700",
            "text-emerald-600",
          ],
          [
            "Outstanding",
            summary?.totalOutstandingProjectCosts,
            <FaClock />,
            "border-orange-200 bg-orange-50 text-orange-700",
            "text-orange-600",
          ],
          [
            "Pending PDC",
            summary?.pendingPdcAmount,
            <FaCreditCard />,
            "border-cyan-200 bg-cyan-50 text-cyan-700",
            "text-cyan-600",
          ],
        ].map(([label, value, icon, cardStyles, iconColor]) => (
          <div
            className={`rounded-xl shadow-sm border p-4 ${cardStyles}`}
            key={label}
          >
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide">
              {label}
              <span className={`${iconColor} text-base`}>{icon}</span>
            </div>
            <div className="mt-2 text-xl font-bold">
              {Number(value || 0).toLocaleString()}
            </div>
          </div>
        ))}
      </div>

      {costAllocationPreview && (
        <div className="bg-white rounded-xl shadow-lg border border-gray-200 mb-5">
          <div className="p-6">
            <h3 className="text-sm font-bold text-slate-700 mb-4">
              Unit Cost Allocation Preview
            </h3>
            {costAllocationPreview.accountantReviewRequired && (
              <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800">
                {costAllocationPreview.accountantReviewMessage ||
                  "Accountant review is required before allocation."}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
              {[
                ["Capitalized Project Cost", costAllocationPreview.capitalizedProjectCost],
                ["Recognized Cost of Sales", costAllocationPreview.recognizedCostOfSales],
                ["Remaining Unrecognized Cost", costAllocationPreview.remainingUnrecognizedCost],
                ["Eligible Total Weight", costAllocationPreview.eligibleTotalWeight],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg bg-slate-50 border p-3">
                  <div className="text-xs text-slate-500">{label}</div>
                  <div className="mt-1 font-bold text-slate-700">
                    {Number(value || 0).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
            <p className="text-xs text-slate-500 mb-3">
              Preview values are indicative until completion and may shift with project costs or eligible unit weights.
            </p>
            {costAllocationPreview.units?.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2 text-left">Unit</th>
                      <th className="px-3 py-2 text-right">Weight</th>
                      <th className="px-3 py-2 text-center">Eligible</th>
                      <th className="px-3 py-2 text-right">Preview Allocated Cost</th>
                    </tr>
                  </thead>
                  <tbody>
                    {costAllocationPreview.units.map((unit) => (
                      <tr key={unit.unitId} className="border-t">
                        <td className="px-3 py-2">{unit.serialNo || unit.unitId}</td>
                        <td className="px-3 py-2 text-right">{unit.costAllocationWeight}</td>
                        <td className="px-3 py-2 text-center">
                          {unit.eligibleForAllocation ? "Yes" : "No"}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {Number(unit.previewAllocatedCost || 0).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      <form
        onSubmit={createCost}
        className="bg-white rounded-xl shadow-lg border border-gray-200 mb-5"
      >
        <div className="p-6">
          <div className="flex items-center border-b border-gray-200 pb-3 mb-5">
            <span className="rounded-full bg-emerald-100 p-2 text-emerald-600 mr-3">
              <FaPlus />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-700">
                Add project cost
              </h2>
              <p className="text-xs text-slate-500">
                Record a registration, construction, or additional project cost.
              </p>
            </div>
          </div>
          <div className="bg-gray-50 rounded-lg p-4 border border-gray-200 mb-4">
            <h3 className="text-sm font-bold text-slate-700 mb-4 flex items-center">
              <FaReceipt className="mr-2 text-indigo-500" /> Cost details
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <label className="text-xs font-semibold text-slate-600">
                Title
                <input
                  className="mt-1 w-full p-2.5 border border-gray-300 rounded-lg text-sm bg-white"
                  name="title"
                  placeholder="e.g. Property registration"
                  value={form.title}
                  onChange={updateForm}
                  required
                  type="text"
                />
              </label>
              <label className="text-xs font-semibold text-slate-600">
                Category
                <select
                  className="mt-1 w-full p-2.5 border border-gray-300 rounded-lg text-sm bg-white"
                  name="category"
                  value={form.category}
                  onChange={updateForm}
                >
                  {CATEGORIES.map((item) => (
                    <option value={item.value} key={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-semibold text-slate-600">
                Total amount
                <input
                  className="mt-1 w-full p-2.5 border border-gray-300 rounded-lg text-sm bg-white"
                  name="totalAmount"
                  type="number"
                  min="0.01"
                  step="0.01"
                  placeholder="0.00"
                  value={form.totalAmount}
                  onChange={updateForm}
                  required
                />
              </label>
              <label className="text-xs font-semibold text-slate-600">
                Cost date
                <div className="relative">
                  <input
                    className="mt-1 w-full p-2.5 pl-9 border border-gray-300 rounded-lg text-sm bg-white"
                    name="costDate"
                    type="date"
                    value={form.costDate}
                    onChange={updateForm}
                    required
                  />
                </div>
              </label>
              <label className="text-xs font-semibold text-slate-600">
                Payee name
                <input
                  className="mt-1 w-full p-2.5 border border-gray-300 rounded-lg text-sm bg-white"
                  name="payeeName"
                  placeholder="Payee name"
                  value={form.payeeName}
                  onChange={updateForm}
                  type="text"
                />
              </label>
              <label className="text-xs font-semibold text-slate-600 md:col-span-3">
                Description
                <textarea
                  className="mt-1 w-full p-2.5 border border-gray-300 rounded-lg text-sm bg-white"
                  name="description"
                  rows="3"
                  placeholder="Add a short description"
                  value={form.description}
                  onChange={updateForm}
                />
              </label>
            </div>
          </div>
          <div className="flex justify-end">
            <button
              className="inline-flex items-center bg-emerald-500 hover:bg-emerald-600 text-white font-bold uppercase text-xs px-5 py-2.5 rounded-lg shadow hover:shadow-md"
              type="submit"
            >
              <FaPlus className="mr-2" /> Create cost
            </button>
          </div>
        </div>
      </form>

      <div className="container mx-auto mb-5">
        <DynamicTableComponent
          fetchDataFunction={loadData}
          setPage={setPage}
          setPageSize={setPageSize}
          pageSize={pageSize}
          page={page}
          data={costs}
          columns={tableColumns}
          totalPages={totalPages}
          totalElements={totalElements}
          loading={loading}
          title="Full Cost History"
          actions={actions}
        />
      </div>

      {/* <div className="hidden">
        <div className="p-5 border-b border-gray-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div><h2 className="text-base font-bold text-slate-700 flex items-center"><FaReceipt className="mr-2 text-indigo-500" /> Cost register</h2><p className="text-xs text-slate-500 mt-1">Review and manage project costs and payment status.</p></div>
          <div className="flex flex-wrap gap-2">
            <select className="border border-gray-300 rounded-lg p-2 text-xs bg-white" value={filters.category} onChange={(e) => setFilters({ ...filters, category: e.target.value })}><option value="">All categories</option>{CATEGORIES.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}</select>
            <select className="border border-gray-300 rounded-lg p-2 text-xs bg-white" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}><option value="">All statuses</option>{["POSTED", "PARTIALLY_PAID", "PAID", "PDC_PENDING", "CANCELLED"].map((status) => <option value={status} key={status}>{status}</option>)}</select>
            <select className="border border-gray-300 rounded-lg p-2 text-xs bg-white" value={filters.vendorId} onChange={(e) => setFilters({ ...filters, vendorId: e.target.value })}><option value="">All vendors</option>{vendors.map((vendor) => <option key={vendor.id} value={vendor.id}>{vendor.name || vendor.vendorName}</option>)}</select>
            <button type="button" className="inline-flex items-center border border-gray-300 rounded-lg px-3 py-2 text-xs font-semibold text-slate-600 bg-white" onClick={() => setSortDir((current) => current === "desc" ? "asc" : "desc")}><FaCalendarAlt className="mr-2 text-indigo-500" /> {sortDir === "desc" ? "Newest first" : "Oldest first"} <FaChevronDown className="ml-2" /></button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50"><tr className="text-left text-xs uppercase tracking-wide text-slate-500"><th className="px-5 py-4">Date</th><th className="px-5 py-4">Cost</th><th className="px-5 py-4">Category</th><th className="px-5 py-4">Vendor / Payee</th><th className="px-5 py-4 text-right">Amount</th><th className="px-5 py-4">Status</th><th className="px-5 py-4 text-right">Action</th></tr></thead>
            <tbody>{filteredCosts.length === 0 ? <tr><td className="px-5 py-10 text-center text-slate-500" colSpan="7">No project costs found.</td></tr> : filteredCosts.map((cost) => <tr key={cost.id} className="border-t border-gray-100 hover:bg-indigo-50 transition-colors"><td className="px-5 py-4 whitespace-nowrap"><div className="flex items-center text-slate-600"><FaCalendarAlt className="mr-2 text-slate-400" />{cost.costDate}</div></td><td className="px-5 py-4"><div className="font-semibold text-slate-700">{cost.title}</div><div className="text-xs text-slate-400">{cost.paymentType}</div></td><td className="px-5 py-4"><span className="inline-flex items-center rounded-full bg-indigo-100 px-2.5 py-1 text-xs font-semibold text-indigo-700">{labelFor(CATEGORIES, cost.category)}</span></td><td className="px-5 py-4 text-slate-600"><div className="flex items-center"><FaUserTie className="mr-2 text-slate-400" />{cost.vendorName || cost.payeeName || "—"}</div></td><td className="px-5 py-4 text-right font-bold text-slate-700">{Number(cost.totalAmount || 0).toLocaleString()}</td><td className="px-5 py-4"><span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyles[cost.status] || "bg-gray-100 text-gray-700"}`}>{statusIcon(cost.status)} {cost.status}</span></td><td className="px-5 py-4 text-right"><button type="button" className="inline-flex items-center rounded-lg bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-600 hover:bg-indigo-100" onClick={() => openDetails(cost.id)}><FaEye className="mr-2" /> View</button></td></tr>)}</tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-gray-200 px-5 py-4 text-xs text-slate-500"><button disabled={page === 0} onClick={() => setPage(page - 1)} className="inline-flex items-center rounded-lg border border-gray-300 px-3 py-2 font-semibold text-indigo-600 disabled:text-gray-400" type="button">Previous</button><span>Page {page + 1} of {Math.max(totalPages, 1)}</span><button disabled={page + 1 >= totalPages} onClick={() => setPage(page + 1)} className="inline-flex items-center rounded-lg border border-gray-300 px-3 py-2 font-semibold text-indigo-600 disabled:text-gray-400" type="button">Next</button></div>
      </div> */}

      {selectedCost && (
        <div className="payback-modal-position">
          <div
            className="bg-white rounded-xl shadow-xl border border-gray-200 w-full max-w-2xl mx-auto overflow-y-auto"
            style={{ maxHeight: "80vh" }}
          >
            <div className="flex items-start justify-between px-6 py-4 border-b border-gray-200">
              <div>
                <h2 className="text-lg font-bold text-slate-700 flex items-center">
                  <FaFileInvoiceDollar className="mr-2 text-emerald-500" />
                  {selectedCost.title}
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  {selectedCost.description}
                </p>
              </div>
              <button
                type="button"
                className="text-emerald-500 hover:text-emerald-700"
                onClick={() => setSelectedCost(null)}
              >
                <FaTimesCircle className="text-xl" />
              </button>
            </div>
            <div className="p-6">
            <div className="grid grid-cols-2 gap-3 mb-5 text-sm">
              <div className="rounded-lg bg-slate-50 p-3">
                <span className="text-xs text-slate-500">Total</span>
                <strong className="block text-slate-700">
                  {selectedCost.totalAmount}
                </strong>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <span className="text-xs text-slate-500">Paid</span>
                <strong className="block text-slate-700">
                  {selectedCost.paidAmount}
                </strong>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <span className="text-xs text-slate-500">Status</span>
                <strong className="block text-slate-700">
                  {selectedCost.status}
                </strong>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <span className="text-xs text-slate-500">Category</span>
                <strong className="block text-slate-700">
                  {labelFor(CATEGORIES, selectedCost.category)}
                </strong>
              </div>
            </div>
            {selectedCost.paymentHistory?.length > 0 && (
              <div className="mb-4">
                <h3 className="font-semibold text-slate-700 mb-2">
                  Payment history
                </h3>
                {selectedCost.paymentHistory.map((item) => (
                  <div
                    key={item.id}
                    className="flex justify-between border-b border-gray-100 py-2 text-sm"
                  >
                    <span>{item.paymentDate}</span>
                    <strong>{item.amount}</strong>
                  </div>
                ))}
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <select
                className="border border-gray-300 rounded-lg p-2.5 text-sm"
                name="organizationAccountId"
                value={payment.organizationAccountId}
                onChange={updatePayment}
              >
                <option value="">Select account</option>
                {accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name || account.accountTitle}
                  </option>
                ))}
              </select>
              <input
                className="border border-gray-300 rounded-lg p-2.5 text-sm"
                name="amount"
                type="number"
                placeholder="Payment amount"
                value={payment.amount}
                onChange={updatePayment}
              />
              <input
                className="border border-gray-300 rounded-lg p-2.5 text-sm"
                name="paymentDate"
                type="date"
                value={payment.paymentDate}
                onChange={updatePayment}
              />
              <input
                className="border border-gray-300 rounded-lg p-2.5 text-sm"
                name="referenceNumber"
                placeholder="Reference number"
                value={payment.referenceNumber}
                onChange={updatePayment}
              />
              <textarea
                className="border border-gray-300 rounded-lg p-2.5 text-sm md:col-span-2"
                name="remarks"
                placeholder="Remarks"
                value={payment.remarks}
                onChange={updatePayment}
              />
            </div>
            <div className="flex flex-wrap justify-end gap-3 mt-6 pt-5 border-t border-gray-200">
              <button
                type="button"
                className="inline-flex items-center bg-indigo-500 hover:bg-indigo-600 text-white rounded-lg px-4 py-2.5 text-xs font-bold"
                onClick={submitPayment}
              >
                <FaMoneyBillWave className="mr-2 text-emerald-300" /> Record payment
              </button>
              {["POSTED", "PARTIALLY_PAID"].includes(selectedCost.status) && (
                <button
                  type="button"
                  className="inline-flex items-center bg-red-500 hover:bg-red-600 text-white rounded-lg px-4 py-2.5 text-xs font-bold"
                  onClick={cancelCost}
                >
                  <FaTimesCircle className="mr-2 text-emerald-300" /> Cancel cost
                </button>
              )}
            </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
