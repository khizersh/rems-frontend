import { MainContext } from "context/MainContext";
import React, { useContext, useEffect, useState } from "react";
import httpService from "utility/httpService";
import { TbFileExport } from "react-icons/tb";
import { EXPENSE_TYPE, INDIRECT_EXPENSE_CATEGORY_ID } from "utility/Utility";
import { useHistory, useParams } from "react-router-dom/cjs/react-router-dom.min";
import { IoArrowBackOutline } from "react-icons/io5";
import { FaReceipt } from "react-icons/fa";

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


const UpdateExpense = () => {
  const { notifySuccess, notifyError } = useContext(MainContext);
  const { expenseId } = useParams();
  const [formData, setFormData] = useState({
    amountPaid: 0,
    creditAmount: 0,
    totalAmount: "",
    vendorAccountId: 0,
    organizationAccountId: "",
    expenseTypeId: 0,
    organizationId: "",
    projectId: 0,
    expenseType: "MISCELLANEOUS",
    accountGroupId: "",
    paymentType: "CASH",
    chequeNumber: "",
    expenseCOAId: 0,
    chequeDate: new Date().toISOString().slice(0, 16),
    expenseTitle: "",
    createdDate: getLocalDate(),
    bankName: "",
    comments: "",
  });

  const [loading, setLoading] = useState(false);
  const [responseMessage, setResponseMessage] = useState("");
  const [ExpenseAccountDropdown, setExpenseAccountDropdown] = useState([]);
  const [expenseAccountGroupId, setExpenseAccountGroupId] = useState("");
  const [dropdowns, setDropdowns] = useState({
    projects: [],
    vendors: [],
    accounts: [],
    expenseTypes: [],
    expenseAccountGroups: [],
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
      accountGroupId: "",
      paymentType: "CASH",
      chequeNumber: "",
      expenseCOAId: 0,
      chequeDate: new Date().toISOString().slice(0, 16),
      expenseTitle: "",
      createdDate: getLocalDate(),
      bankName: "",
      comments: "",
    });
    setExpenseAccountGroupId("");
    setExpenseAccountDropdown([]);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;

    if (name === "expenseAccountGroupId") {
      setExpenseAccountGroupId(value);
      setFormData((prev) => ({
        ...prev,
        accountGroupId: value,
        expenseCOAId: "",
      }));
      return;
    }

    if (name === "paymentType") {
      setFormData((prev) => ({
        ...prev,
        [name]: value,
      }));
      return;
    }

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  useEffect(() => {
    const paid = parseFloat(formData.amountPaid) || 0;
    const credit = parseFloat(formData.creditAmount) || 0;
    const total = paid + credit;

    setFormData((prev) => ({
      ...prev,
      totalAmount: total.toFixed(2),
    }));
  }, [formData.amountPaid, formData.creditAmount]);

  const fetchDropdownData = async () => {
    try {
      const org = JSON.parse(localStorage.getItem("organization")) || null;
      if (!org) return;

      setLoading(true);
      const [projects, vendors, accounts, expenseTypes, expenseAccountGroups] =
        await Promise.all([
        httpService.get(`/project/getAllProjectByOrg/${org.organizationId}`),
        httpService.get(`/vendorAccount/getVendorByOrg/${org.organizationId}`),
        httpService.get(
          `/organizationAccount/getAccountByOrgId/${org.organizationId}`
        ),
        httpService.get(
          `/expense/getAllExpenseTypeByOrgId/${org.organizationId}`
        ),
        httpService.get(
          `/accounting/${org.organizationId}/getAccountGroups?accountCategory=${INDIRECT_EXPENSE_CATEGORY_ID}`
        ),
        ]);

      let accountList = accounts.data?.map((account) => {
        return {
          ...account,
          name: account.name + " - " + account.bankName,
        };
      });
      setDropdowns({
        projects: projects.data || [],
        vendors: vendors.data || [],
        accounts: accountList || [],
        expenseTypes: expenseTypes.data || [],
        expenseAccountGroups: expenseAccountGroups.data?.data || [],
      });
      setLoading(false);
    } catch (err) {
      notifyError(err.message, err.data, 4000);
      setLoading(false);
    }
  };

  const fetchExpense = async (expenseId) => {
    try {
      setLoading(true);

      const response = await httpService.get(
        `/expense/geExpenseById/${expenseId}`
      );

      const expense = response?.data || {};
      setFormData((prev) => ({
        ...prev,
        ...expense,
        createdDate: expense.createdDate
          ? String(expense.createdDate).slice(0, 10)
          : getLocalDate(),
        accountGroupId: expense.accountGroupId || "",
        expenseCOAId: expense.expenseCOAId || "",
      }));
      setExpenseAccountGroupId(expense.accountGroupId || "");

      setLoading(false);
    } catch (err) {
      notifyError(err.message, err.data, 4000);
      setLoading(false);
    }
  };

  const fetchExpenseAccount = async () => {
    setFormData((prev) => ({
      ...prev,
      expenseCOAId: prev.expenseCOAId || 0,
    }));
    setExpenseAccountDropdown([]);

    if (!expenseAccountGroupId) {
      return;
    }

    try {
      setLoading(true);
      const org = JSON.parse(localStorage.getItem("organization")) || null;
      if (!org) return;

      const response = await httpService.get(
        `/accounting/${org?.organizationId}/allChartOfAccounts?accountType=${INDIRECT_EXPENSE_CATEGORY_ID}&accountGroup=${expenseAccountGroupId}`
      );

      setExpenseAccountDropdown(response?.data?.data || []);
    } catch (err) {
      notifyError(err.message, err.data, 4000);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setResponseMessage("");

    try {
      const organization =
        JSON.parse(localStorage.getItem("organization")) || null;

      const requestBody = {
        ...formData,
        organizationId: Number(organization?.organizationId),
        amountPaid: parseFloat(formData.amountPaid || 0),
        creditAmount: parseFloat(formData.creditAmount || 0),
        totalAmount: parseFloat(formData.totalAmount || 0),
        createdDate: formData.createdDate
          ? `${formData.createdDate}T${getCurrentLocalTime()}`
          : formData.createdDate,
      };

      const response = await httpService.post(
        "/expense/updateExpense",
        requestBody
      );
      setLoading(false);
      await notifySuccess(response.responseMessage, 4000);
      resetForm();
    } catch (err) {
      notifyError(err.message, err.data, 4000);
      setLoading(false);
    } finally {
    }
  };

  useEffect(async () => {
    await fetchDropdownData();
    if (expenseId) await fetchExpense(expenseId);
  }, [expenseId]);

  useEffect(() => {
    fetchExpenseAccount();
  }, [expenseAccountGroupId]);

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
    {
      label: "Expense Type",
      name: "expenseTypeId",
      options: dropdowns.expenseTypes,
    },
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
  ];

  const history = useHistory();

  const isFutureDate = (dateStr) => {
    if (!dateStr) return false;
    const selectedDate = new Date(dateStr).toISOString().slice(0, 10);
    const today = new Date().toISOString().slice(0, 10);
    return selectedDate > today;
  };

  return (
    <div className="relative flex flex-col min-w-0 break-words w-full mb-6  border-0">
      <div className="mb-0 py-6">
        <h6 className="text-blueGray-700 text-xl font-bold uppercase">
          <span>
            <button className="">
              <IoArrowBackOutline
                onClick={() => history.goBack()}
                className="back-button-icon inline-block back-button"
                style={{
                  paddingBottom: "3px",
                  paddingRight: "7px",
                  marginBottom: "3px",
                }}
              />
            </button>
          </span>
          Update Expense
        </h6>
      </div>

      <form
        onSubmit={handleSubmit}
        className="py-4 bg-white rounded-12 shadow-lg"
      >
        <div className="flex flex-wrap bg-white">
          <div className="w-full lg:w-12/12 mb-8">
            <div className="flex flex-wrap">
              <div className="w-full lg:w-3/12 "></div>
              <div className="w-full lg:w-6/12 px-5">
                {" "}
                <SelectField
                  label={"Select Expense Type"}
                  name={"expenseType"}
                  value={formData["expenseType"]}
                  onChange={handleChange}
                  options={EXPENSE_TYPE.map((type) => {
                    return {
                      id: type,
                      name: type,
                    };
                  })}
                />
              </div>
              <div className="w-full lg:w-3/12 "></div>
            </div>
          </div>
          {formData.expenseType == "CONSTRUCTION" ? (
            <>
              <div className="w-full lg:w-6/12 px-4 mb-3 border-right-grey">
                <div className="px-4 mb-5">
                  <h2>Expense Detail</h2>
                </div>

                <div className="flex flex-wrap bg-white">
                  {selectFields.map(({ label, name, options }) => (
                    <div key={name} className="w-full lg:w-6/12 px-4 mb-3">
                      <SelectField
                        label={label}
                        name={name}
                        value={formData[name]}
                        onChange={handleChange}
                        options={options}
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="w-full lg:w-6/12 px-4 mb-3">
                <div className="px-4 mb-5">
                  <h2>Payment Detail</h2>
                </div>
                <div className="flex flex-wrap bg-white">
                  {inputFields.map(({ label, name, type, readOnly }) => (
                    <div key={name} className="w-full lg:w-4/12 px-4 mb-3">
                      <InputField
                        label={label}
                        name={name}
                        value={formData[name]}
                        onChange={handleChange}
                        type={type}
                        readOnly={readOnly}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            formData.expenseType == "MISCELLANEOUS" && (
              <div className="w-full px-4 mt-3">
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
              </div>
            )
          )}

          <div className="w-full lg:w-12/12 px-4 text-right">
            <button
              type="submit"
              disabled={loading}
              className="px-4 mt-4 ml-4 bg-lightBlue-500 text-white font-bold uppercase text-xs px-5 py-2 rounded shadow-sm hover:shadow-lg outline-none focus:outline-none ease-linear transition-all duration-150"
            >
              <TbFileExport
                className="w-5 h-5 inline-block "
                style={{ paddingBottom: "3px", paddingRight: "5px" }}
              />
              {loading ? "Submitting..." : "Update Expense"}
            </button>
            {responseMessage && (
              <p className="mt-2 text-sm text-gray-700">{responseMessage}</p>
            )}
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

export default UpdateExpense;
