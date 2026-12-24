import { MainContext } from "context/MainContext";
import React, { useContext, useEffect, useState } from "react";
import httpService from "utility/httpService";
import { TbFileExport } from "react-icons/tb";
import {
  EXPENSE_TYPE,
  INDIRECT_EXPENSE_CATEGORY_ID,
  paymentTypes,
} from "utility/Utility";
import { IoArrowBackOutline } from "react-icons/io5";
import {
  FaTools,
  FaReceipt,
  FaMoneyBillAlt,
  FaBuilding,
  FaTruck,
  FaCreditCard,
  FaCalendarAlt,
} from "react-icons/fa";
import { useHistory } from "react-router-dom/cjs/react-router-dom.min";

const getLocalDate = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const getCurrentLocalTime = (date = new Date()) => {
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const seconds = String(date.getSeconds()).padStart(2, "0");
  return `${hours}:${minutes}:${seconds}`;
};

const AddExpense = () => {
  const { notifySuccess, notifyError, setLoading, loading } =
    useContext(MainContext);

  const [formData, setFormData] = useState({
    amountPaid: 0,
    creditAmount: 0,
    totalAmount: "",
    vendorAccountId: 0,
    organizationAccountId: "",
    expenseTypeId: 0,
    organizationId: "",
    projectId: 0,
    paymentType: "CASH",
    chequeNumber: "",
    expenseCOAId: 0,
    chequeDate: new Date().toISOString().slice(0, 16),
    expenseType: "MISCELLANEOUS",
    expenseTitle: "",
    comments: "",
    createdDate: getLocalDate(),
    bankName: "",
  });

  const [responseMessage, setResponseMessage] = useState("");
  const [ExpenseAccountDropdown, setExpenseAccountDropdown] = useState([]);
  const [expenseAccountGroupId, setExpenseAccountGroupId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [purchaseOrderItemList, setPurchaseOrderItemList] = useState([
    {
      itemsId: "",
      rate: 0,
      quantity: 0,
    },
  ]);
  const [dropdowns, setDropdowns] = useState({
    projects: [],
    vendors: [],
    accounts: [],
    expenseTypes: [],
    expenseAccountGroups: [],
    itemList: [],
  });

  const resetForm = () => {
    setFormData({
      amountPaid: 0,
      creditAmount: 0,
      totalAmount: "",
      vendorAccountId: 0,
      organizationAccountId: "",
      expenseTypeId: 0,
      organizationId: "",
      projectId: 0,
      expenseType: "",
      expenseTitle: "",
      comments: "",
      expenseCOAId: 0,
      paymentType: "CASH",
      chequeNumber: "",
      chequeDate: new Date().toISOString().slice(0, 16),
      createdDate: getLocalDate(),
      bankName: "",
    });
    setPurchaseOrderItemList([
      {
        itemsId: 0,
        rate: 0,
        quantity: 0,
      },
    ]);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;

    if (name === "expenseAccountGroupId") {
      setExpenseAccountGroupId(value);
      return;
    }

    if (name === "paymentType") {
      setFormData((prev) => ({
        ...prev,
        [name]: value,
        // force creditAmount to 0 when switching to CHEQUE
        ...(value === "CHEQUE" ? { creditAmount: 0 } : {}),
        // for CREDIT we keep amountPaid and mirror it into creditAmount
        ...(value === "CREDIT" ? { creditAmount: prev.amountPaid } : {}),
      }));
      return;
    }

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  useEffect(() => {
    if (
      formData.paymentType === "CREDIT" &&
      formData.creditAmount !== formData.amountPaid
    ) {
      setFormData((prev) => ({
        ...prev,
        creditAmount: prev.amountPaid,
      }));
    }
  }, [formData.amountPaid, formData.paymentType, formData.creditAmount]);

  const handleTabChange = (type) => {
    setFormData((prev) => {
      const resetChequeFields =
        prev.paymentType === "CHEQUE"
          ? {
              paymentType: "CASH",
              chequeNumber: "",
              chequeDate: new Date().toISOString().slice(0, 16),
              bankName: "",
            }
          : {};

      return {
        ...prev,
        expenseType: type,
        expenseCOAId: type === "CONSTRUCTION" ? 0 : prev.expenseCOAId,
        ...resetChequeFields,
      };
    });
  };

  const getIconForType = (type) => {
    if (type === "CONSTRUCTION") return FaTools;
    if (type === "MISCELLANEOUS") return FaReceipt;
    return FaMoneyBillAlt;
  };

  useEffect(() => {
    if (formData.expenseType === "CONSTRUCTION") {
      const paid =
        formData.paymentType === "CREDIT"
          ? 0
          : parseFloat(formData.amountPaid) || 0;
      const credit =
        formData.paymentType === "CHEQUE"
          ? 0
          : parseFloat(formData.creditAmount) || 0;
      const total = paid + credit;

      setFormData((prev) => ({
        ...prev,
        totalAmount: total.toFixed(2),
      }));
    } else {
      setFormData((prev) => ({
        ...prev,
        totalAmount: prev.totalAmount,
      }));
    }
  }, [
    formData.amountPaid,
    formData.creditAmount,
    formData.expenseType,
    formData.paymentType,
  ]);

  const fetchDropdownData = async () => {
    try {
      const org = JSON.parse(localStorage.getItem("organization")) || null;
      if (!org) return;

      setLoading(true);

      const [
        projects,
        vendors,
        accounts,
        expenseTypes,
        expenseAccountGroups,
        itemList,
      ] = await Promise.all([
        httpService.get(`/project/getAllProjectByOrg/${org.organizationId}`),
        httpService.get(`/vendorAccount/getVendorByOrg/${org.organizationId}`),
        httpService.get(
          `/organizationAccount/getAccountByOrgId/${org.organizationId}`,
        ),
        httpService.get(
          `/expense/getAllExpenseTypeByOrgId/${org.organizationId}`,
        ),
        httpService.get(
          `/accounting/${org.organizationId}/getAccountGroups?accountCategory=${INDIRECT_EXPENSE_CATEGORY_ID}`,
        ),
        httpService.get(`/items/${org.organizationId}/list`),
      ]);

      let accountList = accounts.data?.map((account) => {
        return {
          ...account,
          name: account.name + " - " + account.bankName,
        };
      });

      console.log(
        "expenseAccountGroups.data.data: ",
        expenseAccountGroups.data.data,
      );

      setDropdowns({
        projects: projects.data || [],
        vendors: vendors.data || [],
        accounts: accountList || [],
        expenseTypes: expenseTypes.data || [],
        expenseAccountGroups: expenseAccountGroups.data.data || [],
        itemList: itemList.data?.data || itemList.data || [],
      });
      setLoading(false);
    } catch (err) {
      notifyError(err.message, err.data, 4000);
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      const organization =
        JSON.parse(localStorage.getItem("organization")) || null;
      if (!organization) return;

      setSubmitting(true);
      setResponseMessage("");
      setLoading(true);

      if (formData.expenseType === "CONSTRUCTION") {
        formData.expenseCOAId = 0;
      }

      const isCheque = formData.paymentType === "CHEQUE";
      const isCredit = formData.paymentType === "CREDIT";
      const amount = parseFloat(formData.amountPaid || 0);
      const paidAmt = isCredit ? 0 : amount;
      const creditAmt = isCheque
        ? 0
        : isCredit
          ? amount
          : parseFloat(formData.creditAmount || 0);

      let requestBody = {
        ...formData,
        organizationId: Number(organization?.organizationId),
        amountPaid: paidAmt,
        creditAmount: creditAmt,
        totalAmount: paidAmt + creditAmt,
        createdDate: formData.createdDate
          ? `${formData.createdDate}T${getCurrentLocalTime()}`
          : formData.createdDate,
      };

      if (requestBody.totalAmount <= 0) {
        setSubmitting(false);
        setLoading(false);
        return notifyError(
          "Expense is empty!",
          "Please enter any amount",
          4000,
        );
      }

      // PDC validation when paymentType is CHEQUE
      if (requestBody.paymentType === "CHEQUE") {
        if (!requestBody.chequeNumber || !requestBody.chequeNumber.trim()) {
          setSubmitting(false);
          setLoading(false);
          return notifyError(
            "Cheque Number is required",
            "Please enter a cheque number for PDC payment",
            4000,
          );
        }
        if (!requestBody.chequeDate) {
          setSubmitting(false);
          setLoading(false);
          return notifyError(
            "Cheque Date is required",
            "Please select a cheque date for PDC payment",
            4000,
          );
        }
        const chequeDay = requestBody.chequeDate.slice(0, 10);
        const today = new Date().toISOString().slice(0, 10);
        if (chequeDay < today) {
          setSubmitting(false);
          setLoading(false);
          return notifyError(
            "Invalid Cheque Date",
            "Cheque date must be today or a future date",
            4000,
          );
        }
        requestBody.chequeDate = chequeDay;
      } else {
        // Remove cheque-only fields for non-CHEQUE payment types
        delete requestBody.chequeNumber;
        delete requestBody.chequeDate;
        delete requestBody.bankName;
      }
      // paymentMode is removed from backend — delete it from request body
      delete requestBody.paymentMode;

      if (
        formData.expenseType === "CONSTRUCTION" &&
        (!formData.vendorAccountId || !formData.projectId)
      ) {
        setSubmitting(false);
        setLoading(false);
        return notifyError(
          "Missing fields",
          "Please select project, vendor and items",
          4000,
        );
      }

      const response = await httpService.post(
        "/expense/addExpense",
        requestBody,
      );
      await notifySuccess(response.responseMessage, 4000);
      resetForm();
    } catch (err) {
      notifyError(err.message, err.data, 4000);
    } finally {
      setLoading(false);
      setSubmitting(false);
    }
  };

  // Fetch Expense Account
  const fetchExpenseAccount = async () => {
    setFormData((prev) => ({
      ...prev,
      expenseCOAId: 0,
    }));
    setExpenseAccountDropdown([]);
    setLoading(true);

    try {
      setLoading(true);
      const org = JSON.parse(localStorage.getItem("organization")) || null;
      if (!org) return;

      const response = await httpService.get(
        `/accounting/${org?.organizationId}/allChartOfAccounts?accountType=${INDIRECT_EXPENSE_CATEGORY_ID}&accountGroup=${expenseAccountGroupId}`,
      );

      setExpenseAccountDropdown(response?.data?.data || []);
    } catch (err) {
      notifyError(err.message, err.data, 4000);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchExpenseAccount();
  }, [expenseAccountGroupId]);

  useEffect(() => {
    fetchDropdownData();
  }, []);

  const selectFields = [
    {
      label: "Select Project",
      name: "projectId",
      options: dropdowns.projects,
    },
    {
      label: "Select Vendor",
      name: "vendorAccountId",
      options: dropdowns.vendors,
    },
    {
      label: "Select Account",
      name: "organizationAccountId",
      options: dropdowns.accounts,
    },
    // {
    //   label: "Expense Type",
    //   name: "expenseTypeId",
    //   options: dropdowns.expenseTypes,
    // },
  ];

  const inputFields = [
    { label: "Amount Paid", name: "amountPaid", type: "number" },
    { label: "Credit Amount", name: "creditAmount", type: "number" },
    {
      label: "Total Amount",
      name: "totalAmount",
      type: "number",
      readOnly: true,
    },
    // { label: "Created Date", name: "createdDate", type: "datetime-local" },
  ];

  const history = useHistory();

  const isFutureDate = (dateStr) => {
    if (!dateStr) return false;
    const selectedDate = new Date(dateStr).toISOString().slice(0, 10);
    const today = new Date().toISOString().slice(0, 10);
    return selectedDate > today;
  };

  return (
    <div className="relative flex flex-col min-w-0 break-words w-full mb-6 border-0">
      {/* Header */}
      <div className="mb-4 py-4">
        <h6 className="text-blueGray-700 text-lg font-bold uppercase flex items-center">
          <button onClick={() => history.goBack()} className="mr-3">
            <IoArrowBackOutline
              className="text-xl"
              style={{ color: "#64748b" }}
            />
          </button>
          <FaMoneyBillAlt className="mr-2" style={{ color: "#10b981" }} />
          Add Expense
        </h6>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-xl shadow-lg border border-gray-200"
      >
        {/* Expense Type Tabs */}
        <div className="px-6 pt-6 pb-4 border-b border-gray-200">
          <div className="flex justify-center">
            <div
              className="bg-gray-100 p-1 rounded-lg inline-flex"
              style={{ gap: "0.25rem" }}
            >
              {EXPENSE_TYPE.map((type) => {
                const Icon = getIconForType(type);
                const isActive = formData.expenseType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => handleTabChange(type)}
                    className={`inline-flex items-center px-4 py-2 rounded-md transition-all duration-200 text-xs font-bold uppercase tracking-wide ${
                      isActive
                        ? "bg-white text-gray-700 shadow-sm"
                        : "text-gray-500 hover:text-gray-700 hover:bg-gray-50"
                    }`}
                  >
                    <Icon
                      className="mr-2"
                      style={{
                        fontSize: "14px",
                        color: isActive ? "#3b82f6" : "#94a3b8",
                      }}
                    />
                    {type.replace("_", " ")}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="p-6">
          {formData.expenseType == "CONSTRUCTION" ? (
            <div className="flex flex-wrap -mx-2">
              {/* Expense Detail Section */}
              <div className="w-full lg:w-6/12 px-2 mb-4">
                <div className="bg-gray-50 rounded-lg p-4 border border-gray-200 h-full">
                  <h3 className="text-sm font-bold text-gray-700 mb-4 flex items-center border-b border-gray-200 pb-2">
                    <FaBuilding
                      className="mr-2"
                      style={{ fontSize: "14px", color: "#6366f1" }}
                    />
                    Expense Details
                  </h3>
                  <div className="flex flex-wrap -mx-2">
                    {selectFields.map(({ label, name, options }) => (
                      <div key={name} className="w-full lg:w-6/12 px-2 mb-3">
                        <SelectField
                          label={label}
                          name={name}
                          value={formData[name]}
                          onChange={handleChange}
                          options={options}
                        />
                      </div>
                    ))}
                    <div className="w-full lg:w-6/12 px-2 mb-3">
                      <InputField
                        label="Expense Title"
                        name="expenseTitle"
                        value={formData.expenseTitle}
                        onChange={handleChange}
                        type="text"
                        readOnly={false}
                      />
                    </div>
                    <div className="w-full px-2 mt-2">
                      <InputField
                        label="Narrations"
                        name="comments"
                        value={formData.comments}
                        onChange={handleChange}
                        type="text"
                        readOnly={false}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Payment Detail Section */}
              <div className="w-full lg:w-6/12 px-2 mb-4">
                <div className="bg-gray-50 rounded-lg p-4 border border-gray-200 h-full">
                  <h3 className="text-sm font-bold text-gray-700 mb-4 flex items-center border-b border-gray-200 pb-2">
                    <FaCreditCard
                      className="mr-2"
                      style={{ fontSize: "14px", color: "#10b981" }}
                    />
                    Payment Details
                  </h3>
                  <div className="flex flex-wrap -mx-2">
                    <div className="w-full lg:w-6/12 px-2 mb-3">
                      <SelectField
                        label="Payment Type"
                        name="paymentType"
                        value={formData.paymentType}
                        onChange={handleChange}
                        options={paymentTypes}
                      />
                    </div>
                    {formData.paymentType === "CHEQUE" ||
                    formData.paymentType === "CREDIT" ? (
                      <div className="w-full lg:w-6/12 px-2 mb-3">
                        <InputField
                          label="Amount"
                          name="amountPaid"
                          value={formData.amountPaid}
                          onChange={handleChange}
                          type="number"
                          readOnly={false}
                        />
                      </div>
                    ) : (
                      inputFields.map(({ label, name, type, readOnly }) => (
                        <div key={name} className="w-full lg:w-6/12 px-2 mb-3">
                          <InputField
                            label={label}
                            name={name}
                            value={formData[name]}
                            onChange={handleChange}
                            type={type}
                            readOnly={readOnly}
                          />
                        </div>
                      ))
                    )}
                    {formData.paymentType === "CHEQUE" && (
                      <>
                        <div className="w-full lg:w-6/12 px-2 mb-3">
                          <InputField
                            label="Cheque No"
                            name="chequeNumber"
                            value={formData.chequeNumber}
                            onChange={handleChange}
                            type="text"
                            readOnly={false}
                          />
                        </div>
                        <div className="w-full lg:w-6/12 px-2 mb-3">
                          <InputField
                            label="Cheque Date"
                            type="datetime-local"
                            name="chequeDate"
                            value={formData.chequeDate}
                            onChange={handleChange}
                            readOnly={false}
                          />
                          {isFutureDate(formData.chequeDate) && (
                            <p className="text-xs text-amber-600 mt-1 font-semibold">
                              ⓘ This is a post-dated cheque which does not
                              deduct amount immediately
                            </p>
                          )}
                        </div>
                        <div className="w-full lg:w-6/12 px-2 mb-3">
                          <InputField
                            label="Bank Name"
                            name="bankName"
                            value={formData.bankName}
                            onChange={handleChange}
                            type="text"
                            readOnly={false}
                          />
                        </div>
                      </>
                    )}
                    <div className="w-full px-2 mb-3">
                      <InputField
                        label="Created Date"
                        type="date"
                        name="createdDate"
                        value={formData.createdDate}
                        onChange={handleChange}
                        readOnly={false}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : formData.expenseType == "MISCELLANEOUS" ? (
            <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
              <h3 className="text-sm font-bold text-gray-700 mb-4 flex items-center border-b border-gray-200 pb-2">
                <FaReceipt
                  className="mr-2"
                  style={{ fontSize: "14px", color: "#8b5cf6" }}
                />
                Miscellaneous Expense
              </h3>
              <div className="flex flex-wrap -mx-2">
                <div className="w-full lg:w-4/12 px-2 mb-3">
                  <SelectField
                    label="Select Account"
                    name="organizationAccountId"
                    value={formData.organizationAccountId}
                    onChange={handleChange}
                    options={dropdowns.accounts}
                  />
                </div>
                <div className="w-full lg:w-4/12 px-2 mb-3">
                  <InputField
                    label="Expense Title"
                    name="expenseTitle"
                    value={formData.expenseTitle}
                    onChange={handleChange}
                    type="text"
                    readOnly={false}
                  />
                </div>
                <div className="w-full lg:w-4/12 px-2 mb-3">
                  <InputField
                    label="Amount"
                    name="amountPaid"
                    value={formData.amountPaid}
                    onChange={handleChange}
                    type="number"
                    readOnly={false}
                  />
                </div>
                <div className="w-full lg:w-4/12 px-2 mb-3">
                  <SelectField
                    label="Payment Type"
                    name="paymentType"
                    value={formData.paymentType}
                    onChange={handleChange}
                    options={[
                      { id: "CASH", name: "Cash Payment" },
                      { id: "ONLINE", name: "Online Payment" },
                      { id: "PAY_ORDER", name: "Pay Order" },
                    ]}
                  />
                </div>
                {formData.paymentType === "CHEQUE" && (
                  <>
                    <div className="w-full lg:w-4/12 px-2 mb-3">
                      <InputField
                        label="Cheque No"
                        name="chequeNumber"
                        value={formData.chequeNumber}
                        onChange={handleChange}
                        type="text"
                        readOnly={false}
                      />
                    </div>
                    <div className="w-full lg:w-4/12 px-2 mb-3">
                      <InputField
                        label="Cheque Date"
                        type="datetime-local"
                        name="chequeDate"
                        value={formData.chequeDate}
                        onChange={handleChange}
                        readOnly={false}
                      />
                      {isFutureDate(formData.chequeDate) && (
                        <p className="text-xs text-amber-600 mt-1 font-semibold">
                          ⓘ This is a post-dated cheque which does not deduct
                          amount immediately
                        </p>
                      )}
                    </div>
                    <div className="w-full lg:w-4/12 px-2 mb-3">
                      <InputField
                        label="Bank Name"
                        name="bankName"
                        value={formData.bankName}
                        onChange={handleChange}
                        type="text"
                        readOnly={false}
                      />
                    </div>
                  </>
                )}
                <div className="w-full lg:w-4/12 px-2 mb-3">
                  <InputField
                    label="Created Date"
                    type="date"
                    name="createdDate"
                    value={formData.createdDate}
                    onChange={handleChange}
                    readOnly={false}
                  />
                </div>
                <div className="w-full lg:w-4/12 px-2 mb-3">
                  <SelectField
                    label="Expense Account Group"
                    name="expenseAccountGroupId"
                    value={expenseAccountGroupId}
                    onChange={handleChange}
                    options={dropdowns.expenseAccountGroups}
                  />
                </div>
                <div className="w-full lg:w-4/12 px-2 mb-3">
                  <SelectField
                    label="Expense Account"
                    name="expenseCOAId"
                    value={formData.expenseCOAId}
                    onChange={handleChange}
                    options={ExpenseAccountDropdown}
                  />
                </div>
                <div className="w-full px-2 mb-3">
                  <InputField
                    label="Narrations"
                    name="comments"
                    value={formData.comments}
                    onChange={handleChange}
                    type="text"
                    readOnly={false}
                  />
                </div>
              </div>
            </div>
          ) : null}

          {/* Action Buttons */}
          <div className="flex justify-end mt-6 pt-4 border-t border-gray-200">
            <button
              type="button"
              onClick={() => history.goBack()}
              className="bg-gray-100 text-gray-700 font-bold uppercase text-xs px-5 py-2 rounded shadow-sm hover:shadow-md hover:bg-gray-200 transition-all mr-3 inline-flex items-center"
            >
              <IoArrowBackOutline
                className="mr-1"
                style={{ color: "#64748b" }}
              />
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || submitting}
              className="bg-lightBlue-500 text-white font-bold uppercase text-xs px-5 py-2 rounded shadow-sm hover:shadow-lg outline-none focus:outline-none ease-linear transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center"
            >
              <TbFileExport className="mr-1" style={{ color: "white" }} />
              {submitting ? "Submitting..." : "Add Expense"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

const InputField = ({
  label,
  name,
  value,
  onChange,
  type = "text",
  readOnly = false,
}) => (
  <div>
    <label className="block text-xs font-medium text-gray-700 mb-1">
      {label}
    </label>
    <input
      type={type}
      name={name}
      value={value}
      onChange={onChange}
      readOnly={readOnly}
      className={`w-full p-2 border rounded-lg ${
        readOnly ? "bg-gray-100 cursor-not-allowed" : ""
      }`}
    />
  </div>
);

const SelectField = ({ label, name, value, onChange, options }) => (
  <div>
    <label className="block text-xs font-small mb-1">{label}</label>
    <select
      name={name}
      value={value}
      onChange={onChange}
      className="border rounded-lg px-3 py-2 w-full"
    >
      <option value="">Select</option>
      {options.map((opt) => (
        <option key={opt.id} value={opt.id}>
          {opt.name || opt.title}
        </option>
      ))}
    </select>
  </div>
);

export default AddExpense;
