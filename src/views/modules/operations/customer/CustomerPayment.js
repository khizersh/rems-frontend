import React, { useEffect, useState, useContext } from "react";
import httpService from "../../../../utility/httpService.js";
import { MainContext } from "context/MainContext.js";
import DynamicTableComponent from "../../../../components/table/DynamicTableComponent.js";
import {
  useHistory,
  useParams,
  useLocation,
} from "react-router-dom/cjs/react-router-dom.min.js";
import { FaEye, FaFilter, FaPen, FaTrashAlt } from "react-icons/fa";
import { FaMoneyBillTrendUp } from "react-icons/fa6";
import DynamicDetailsModal from "components/CustomerComponents/DynamicModal.js";
import DynamicFormModal from "components/CustomerComponents/DynamicFormModal.js";
import PaymentModalAdd from "./component/PaymentModalAdd.js";
import PaymentModalFetch from "./component/PaymentModalFetch.js";
import PaymentModalPostAccount from "./component/PaymentModalPostAccount.js";
import { BsFillSave2Fill } from "react-icons/bs";
import { MdPrint } from "react-icons/md";
import { RxCross2 } from "react-icons/rx";
import {
  formatPaymentSchedule,
  getOrdinal,
} from "../../../../utility/Utility.js";
import PaymentSchedule from "components/PaymentSchedule/PaymentSchedule.js";
import { MdAccountBalance } from "react-icons/md";
import "../../../../assets/styles/projects/project.css";

import Card from "views/analytics/Card.js";

export default function CustomerPayment() {
  const {
    loading,
    setLoading,
    notifyError,
    notifySuccess,
    notifyWarning,
    backdrop,
    setBackdrop,
  } = useContext(MainContext);
  const location = useLocation();
  const { customerAccountId } = useParams();
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [isFormModalOpenFetch, setIsFormModalOpenFetch] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingPayment, setEditingPayment] = useState(null);
  const [isFormModalOpenPostAccount, setIsFormModalOpenPostAccount] =
    useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [projects, setProjects] = useState([]);
  const [customerAccountFilterId, setCustomerAccountFilterId] = useState(""); // The ID of the selected project or floor
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [totalElements, setTotalElements] = useState(0);
  const [selectedPaymentFetch, setSelectedPaymentFetch] = useState(null);
  const [selectedPaymentPostAccount, setSelectedPostAccount] = useState(null);
  const [filterProject, setFilterProject] = useState("");
  const [selectedPayment, setSelectedPayment] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [defaultCustomerName, setDefaultCustomerName] = useState("");
  const [payInstallment, setPayInstallment] = useState({
    id: 0,
    receivedAmount: 0,
    addedAmount: 0,
    paymentType: "CASH",
    serialNo: 0,
    customerAccountId: null,
    customerPaymentDetails: [
      {
        amount: 0,
        paymentType: "CASH",
        chequeNo: null,
        chequeDate: null,
        customerPaymentReason: null,
        createdDate: new Date().toISOString().slice(0, 16),
      },
    ],
    organizationAccountDetails: [],
  });

  const [postAccountRequest, setPostAccountRequest] = useState({
    id: 0,
    receivedAmount: 0,
    addedAmount: 0,
    paymentType: "CASH",
    serialNo: 0,
    customerAccountId: null,
    organizationAccountDetails: [],
  });
  const [customerAccountList, setCustomerAccountList] = useState([]);
  const [customerAccount, setCustomerAccount] = useState(null);
  const [bookingComplete, setBookingComplete] = useState(false);
  const [selectedCustomerAccount, setSelectedCustomerAccount] = useState(null);
  const [customerPaymentList, setCustomerPaymentList] = useState([]);
  const [scheduleBreakdown, setScheduleBreakdown] = useState([]);

  useEffect(() => {
    fetchCustomerPaymentsAndScheduleAndCustomerAccount();
  }, [selectedCustomerAccount, page, pageSize]);

  useEffect(() => {
    let organizationLocal = JSON.parse(localStorage.getItem("organization"));
    if (organizationLocal) {
      fetchCustomerAccountList(
        organizationLocal.organizationId,
        "organization"
      );
    }
    fetchProjects();
  }, []);

  useEffect(() => {
    const queryParams = new URLSearchParams(location.search);
    const myParam = queryParams.get("cName");
    setCustomerName(myParam || "");
    setDefaultCustomerName(myParam || "");
  }, []);

  const fetchCustomerAccountList = async (id, filteredBy) => {
    setLoading(true);
    try {
      let request = {
        id: id,
        filteredBy: filteredBy,
      };

      const response = await httpService.post(
        `/customerAccount/getNameIdsByIds`,
        request
      );

      setCustomerAccountList(response.data || []);
    } catch (err) {
      // notifyError(err.message, err.data, 4000);
    } finally {
      setLoading(false);
    }
  };

  const fetchPaymentSchedule = async (accountId) => {
    try {
      setLoading(true);
      let paymentRequest = {
        id: accountId,
        paymentScheduleType: "CUSTOMER",
      };
      const responsePayment = await httpService.post(
        `/paymentSchedule/getByCustomerAccount`,
        paymentRequest
      );

      const scheduleData = responsePayment?.data;

      const obj = [];
      var remaining = scheduleData.totalAmount;

      if (scheduleData.downPayment > 0) {
        remaining -= scheduleData.downPayment;
        obj.push({
          description: "Down Payment / Booking",
          amount: scheduleData.downPayment,
          remaining: remaining,
        });
      }
      if (
        scheduleData?.paymentPlanType == "INSTALLMENT_RANGE" &&
        scheduleData.monthWisePaymentList?.length > 0
      ) {
        const array = formatPaymentSchedule(scheduleData);

        array.map((formattedMonthly) => {
          obj.push({
            ...formattedMonthly,
            remaining: (remaining -= formattedMonthly.amount),
          });
        });

        if (scheduleData.quarterlyPayment > 0) {
          const totalAmount = querterlyCount * scheduleData.quarterlyPayment;
          remaining -= totalAmount;
          const querterlyCount = Math.floor(scheduleData.durationInMonths / 3);

          if (querterlyCount > 0)
            obj.push({
              description: `Quarterly Payment / Booking ( ${scheduleData.quarterlyPayment} x ${querterlyCount} )`,
              amount: totalAmount,
              remaining: remaining,
            });
        }

        if (scheduleData.halfYearlyPayment > 0) {
          const halfYearlyCount = Math.floor(scheduleData.durationInMonths / 6);
          const totalAmount = halfYearlyCount * scheduleData.halfYearlyPayment;
          remaining -= totalAmount;

          if (halfYearlyCount > 0)
            obj.push({
              description: `Half Yearly Payment / Booking ( ${scheduleData.halfYearlyPayment} x ${halfYearlyCount} )`,
              amount: totalAmount,
              remaining: remaining,
            });
        }

        if (scheduleData.yearlyPayment > 0) {
          const yearlyCount = Math.floor(scheduleData.durationInMonths / 12);
          const totalAmount = yearlyCount * scheduleData.yearlyPayment;
          remaining -= totalAmount;
          if (yearlyCount > 0)
            obj.push({
              description: `Half Yearly Payment / Booking ( ${scheduleData.yearlyPayment} x ${yearlyCount} )`,
              amount: totalAmount,
              remaining: remaining,
            });
        }

        if (scheduleData.onPossessionPayment > 0) {
          remaining -= scheduleData.onPossessionPayment;
          obj.push({
            description: "On Possession",
            amount: scheduleData.onPossessionPayment,
            remaining: remaining,
          });
        }
      } else if (
        scheduleData?.paymentPlanType == "INSTALLMENT_SPECIFIC" &&
        scheduleData.monthSpecificPaymentList?.length > 0
      ) {
        scheduleData.monthSpecificPaymentList.map((specific) => {
          remaining -= specific.amount;
          obj.push({
            description: `${specific.month} - ${specific.year} `,
            amount: specific.amount,
            remaining: remaining,
          });
        });
      }

      setScheduleBreakdown(obj);
    } catch (error) {
    } finally {
      setLoading(false);
    }
  };

  const fetchCustomerPaymentList = async (accountId) => {
    try {
      setLoading(true);
      const requestBody = {
        id: accountId,
        page,
        size: pageSize,
        sortBy: "id",
        sortDir: "asc",
      };

      const response = await httpService.post(
        "/customerPayment/getByCustomerAccountId",
        requestBody
      );

      setCustomerPaymentList(response?.data?.content || []);
      setTotalPages(response?.data?.totalPages || 0);
      setTotalElements(response?.data?.totalElements || 0);
    } catch (error) {
    } finally {
      setLoading(false);
    }
  };

  const fetchCustomerPaymentsAndScheduleAndCustomerAccount = async () => {
    try {
      if (!customerAccountId && !selectedCustomerAccount) {
        return;
      }

      let accountId = selectedCustomerAccount
        ? selectedCustomerAccount
        : customerAccountId;

      setLoading(true);
      fetchCustomerPaymentList(accountId);
      fetchPaymentSchedule(accountId);
      fetchCustomerAccount(accountId);
    } catch (err) {
      notifyError(err.message, err.data, 4000);
    } finally {
    }
  };

  const fetchCustomerAccount = async (accountId) => {
    try {
      setLoading(true);
      const response = await httpService.get(
        `/customerAccount/getById/${accountId}`
      );
      setCustomerAccount(response?.data);
      // Check if booking is complete
      if (response?.data?.bookingId) {
        try {
          const bookingResponse = await httpService.get(
            `/booking/getDetailById/${response.data.bookingId}`
          );
          setBookingComplete(bookingResponse?.data?.bookingComplete || false);
        } catch (err) {
          setBookingComplete(false);
        }
      } else {
        setBookingComplete(false);
      }
    } catch (error) {
      setBookingComplete(false);
    } finally {
      setLoading(false);
    }
  };

  const fetchProjects = async () => {
    try {
      const organization =
        JSON.parse(localStorage.getItem("organization")) || null;
      if (organization) {
        const response = await httpService.get(
          `/project/getAllProjectByOrg/${organization.organizationId}`
        );
        setProjects(response.data || []);
      }
    } catch (err) {
      // notifyError(err.message, err.data, 4000);
    }
  };

  const changeSelectedProjected = (projectId) => {
    setPage(0);
    setFilterProject(projectId);
    setSelectedCustomerAccount(null);
    setCustomerAccountFilterId("");

    if (projectId) {
      fetchCustomerAccountList(projectId, "project");
    } else {
      const organization =
        JSON.parse(localStorage.getItem("organization")) || null;
      if (organization) {
        fetchCustomerAccountList(organization.organizationId, "organization");
      }
      setCustomerName(defaultCustomerName || "");
    }
  };

  const changeCustomerAccount = (accountId) => {
    if (accountId) {
      setPage(0);
      setSelectedCustomerAccount(accountId);
      setCustomerAccountFilterId(accountId);
      const selectedAccount = customerAccountList.find(
        (customer) => customer.accountId == accountId
      );
      setCustomerName(selectedAccount?.customerName || defaultCustomerName || "");
    } else {
      setSelectedCustomerAccount(null);
      setCustomerAccountFilterId("");
      setCustomerName(defaultCustomerName || "");
    }
  };

  const handleClearFilters = () => {
    const organization =
      JSON.parse(localStorage.getItem("organization")) || null;

    setPage(0);
    setFilterProject("");
    setSelectedCustomerAccount(null);
    setCustomerAccountFilterId("");
    setCustomerName(defaultCustomerName || "");

    if (organization) {
      fetchCustomerAccountList(organization.organizationId, "organization");
    }

    if (!customerAccountId) {
      setCustomerAccount(null);
      setCustomerPaymentList([]);
      setScheduleBreakdown([]);
      setTotalPages(0);
      setTotalElements(0);
      setBookingComplete(false);
    }
  };

  const tableColumns = [
    { header: "Received Amount", field: "amount" },
    {
      header: "State",
      field: "paymentStatus",
      render: (value) => {
        const baseClass = "font-semibold uppercase";
        if (value === "PAID")
          return <span className={`${baseClass} text-green-600`}>{value}</span>;
        if (value === "PENDING")
          return <span className={`${baseClass} text-blue-600`}>{value}</span>;
        if (value === "UNPAID")
          return <span className={`${baseClass} text-red-600`}>{value}</span>;
        return <span className={`${baseClass} text-gray-600`}>{value}</span>;
      },
    },
    {
      header: "Posted To Account",
      field: "paymentAddedToAccount",
      render: (value) => {
        const baseClass = "font-semibold uppercase";
        if (value === true)
          return (
            <span className={`${baseClass} text-center text-green-600`}>
              Yes
            </span>
          );
        if (value === false)
          return <span className={`${baseClass} text-red-600`}>N0</span>;
      },
    },
    { header: "Date", field: "createdDate" },
  ];

  // PAYMENT CHANGE WORKING HERE
  const handlePaymentModalAdd = () => {
    if (customerAccount == null) {
      return notifyWarning("Please select Account!");
    }
    if (bookingComplete) {
      return notifyError(
        "Booking Complete",
        "This booking is marked complete. No further payments are allowed.",
        4000
      );
    }
    
    toggleModal();
  };

  const handleDetailModal = (data) => {
    
    const name = customerAccountList.find(
      (custom) => custom.accountId == selectedCustomerAccount
    );

    const formattedPaymentInfo = {
      "Payment Info": {
        "Customer Name": name?.customerName || customerName,
        "Unit Serial No": data?.serialNo,
        "Installment Amount": data?.amount,
        "Received Amount": data?.receivedAmount,
        "Payment Type": data?.paymentType,
        "Payment Status": data?.paymentStatus,
      },
      "Audit Info": {
        "Created By": data?.createdBy,
        "Updated By": data?.updatedBy,
        "Created Date": data?.createdDate,
        "Updated Date": data?.updatedDate,
      },
    };

    setSelectedPayment(formattedPaymentInfo);
    toggleModalDetail();
  };

  const handlePrintSlip = async (customerPayment) => {
    const customer = customerAccountList.find(
      (custom) => custom.accountId == customerPayment.customerAccountId
    );

    if (
      (customerPayment.paymentStatus &&
        customerPayment.paymentStatus == "PAID") ||
      customerPayment.paymentStatus == "PENDING"
    ) {
      if (customer.customerId) {
        const request = {
          customerId: customer.customerId,
          customerPaymentId: customerPayment.id,
        };
        const response = await httpService.post(
          `/customer/getFullDetailsByCustomerId`,
          request
        );
        if (response) {
          let data = {
            ...response.data,
            ...customerPayment,
          };

          const sumDetailAmount = data.paymentDetails.reduce((sum, item, i) => {
            return sum + (parseFloat(item.amount) || 0);
          }, 0);

          const organization =
            JSON.parse(localStorage.getItem("organization")) || {};
          if (organization) {
            const formatedData = {
              orgTitle: organization?.name || "-",
              orgAddress: organization?.address || "-",
              orgContact: organization?.contactNo || "-",
              contactNo: data.customer?.contactNo || "-",
              customerName: data.customer?.customerName || "-",
              cnic: data.customer?.nationalId || "-",
              fatherHusbandName: data.customer?.guardianName || "-",
              address: data.customer?.customerAddress || "-",
              flatNo: data.customer?.unitSerial || "-",
              floor: data.customer?.floorNo?.toString() || "-",
              projectName: data.customer?.projectName || "-",
              type: data.customer?.unitType || "-",
              paymentType: data.payment?.paymentType || "-",
              amount: sumDetailAmount || 0,
              receiptNo: data.payment?.id || "-",
              createdAt: data.payment?.createdDate || "-",
              customerPaymentDetails: data.paymentDetails,
            };

            const win = window.open("", "_blank");
            const printContent = generateReceiptHTML(formatedData); // 👈 generate HTML string
            win.document.write(printContent);
            win.document.close();
            win.focus();
            setTimeout(() => win.print(), 500); // slight delay to render
          }
        }
      }
    } else {
      notifyError(
        customerPayment.paymentStatus + " payments not allowed!",
        "",
        4000
      );
    }
  };

  const generateReceiptHTML = (data) => {
    const {
      orgTitle,
      orgAddress,
      orgContact,
      contactNo,
      customerName,
      cnic,
      fatherHusbandName,
      address,
      flatNo,
      projectName,
      floor,
      type,
      amount,
      receiptNo,
      customerPaymentDetails,
    } = data;

    const formattedDate = new Date().toLocaleString();

    const generateSingleReceipt = (copyType) => {
      return `
      <div class="receipt-container page">
        <div class="header">
          <h2>${orgTitle}</h2>
          <p>${orgAddress}</p>
          <p>${orgContact}</p>
          <div class="receipt-title">RECEIPT – ${copyType}</div>
        </div>

        <div class="info">
          <div>
            <p><strong>Receipt No:</strong> ${receiptNo}</p>
            <p><strong>Customer Name:</strong> ${customerName}</p>
            <p><strong>CNIC:</strong> ${cnic}</p>
            <p><strong>Father / Husband Name:</strong> ${fatherHusbandName}</p>
            <p><strong>Contact No:</strong> ${contactNo}</p>
            <p><strong>Address:</strong> ${address}</p>
            <p><strong>Receipt Date:</strong> ${formattedDate}</p>
          </div>
          <div>
            <p><strong>Project:</strong> ${projectName}</p>
            <p><strong>Floor:</strong> ${getOrdinal(floor)}</p>
            <p><strong>Unit No:</strong> ${flatNo}</p>
            <p><strong>Type:</strong> ${type}</p>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th>Sr#</th>
              <th>Paid Date</th>
              <th>Type</th>
              <th>Payment Method</th>
              <th>Cheque No</th>
              <th>Cheque Date</th>
              <th>Receipt Amount</th>
            </tr>
          </thead>
          <tbody>
            ${customerPaymentDetails
              .map((detail, ind) => {
                return `
                <tr>
                  <td>${ind + 1}</td>
                  <td>${detail.createdDate.split("T")[0]}</td>
                  <td>${detail.customerPaymentReason}</td>
                  <td>${detail.paymentType}</td>
                  <td>${detail.chequeNo ? detail.chequeNo : "-"}</td>
                  <td>${
                    detail.chequeDate ? detail.chequeDate.split("T")[0] : "-"
                  }</td>
                  <td>${parseFloat(detail.amount).toLocaleString()}</td>
                </tr>
              `;
              })
              .join("")}
          </tbody>
        </table>

        <h3 style="text-align: right;">Grand Total: ${parseFloat(
          amount
        ).toLocaleString()}</h3>

        <div class="footer">
          <div class="footer-div">
            <p><strong>Print Date:</strong> ${formattedDate}</p>
          </div>
          <div class="signature">
            <p>Signature</p>
          </div>
        </div>
      </div>
    `;
    };

    return `
  <html>
    <head>
      <title>Receipt</title>
      <style>
        body { font-family: Arial, sans-serif; font-size: 14px; margin: 20px; }
        .receipt-container { width: 800px; margin: auto; }
        .header { text-align: center; }
        .header h2 { margin: 0; font-size: 20px; }
        .header p { margin: 0; font-size: 12px; }
        .receipt-title { font-weight: bold; font-size: 16px; background: #000; color: #fff; padding: 5px; display: inline-block; margin: 10px 0; }
        .info { display: flex; justify-content: space-between; margin-top: 20px; }
        .info div { width: 48%; }
        table { width: 100%; border-collapse: collapse; margin-top: 20px; }
        th, td { border: 1px solid black; padding: 8px; text-align: left; font-size : 13px; }
        .footer { margin-top: 30px; border-top : 1px solid black; }
        .footer-div { display: flex; justify-content: space-left;}
        .signature { width: 220px;
          margin-left: auto;
          margin-top: 40px;
          text-align: center;
          border-top: 1px solid #000;
          padding-top: 6px;
          font-size: 14px; }
              
        /* 🔥 Ensures each copy prints on a separate page */
        .page { page-break-after: always; }
        .page:last-child { page-break-after: auto; }
      </style>
    </head>
    <body>
      ${generateSingleReceipt("Customer Copy")}
      ${generateSingleReceipt("Builder Copy")}
    </body>
  </html>`;
  };

  const toggleModal = () => {
    setBackdrop(!backdrop);
    setIsFormModalOpen(!isFormModalOpen);
    onResetForm();
    onResetFormDetail();
  };

  const toggleModalFetch = (payment) => {
    setSelectedPaymentFetch(payment);
    setBackdrop(!backdrop);
    setIsFormModalOpenFetch(!isFormModalOpenFetch);
    onResetForm();
    onResetFormDetail();
  };

  const toggleModalPostAccount = (payment) => {
    if (payment?.paymentAddedToAccount === true)
      return notifyError("Already Posted To Account!", 4000);

    setSelectedPostAccount(payment);
    setBackdrop(!backdrop);
    setIsFormModalOpenPostAccount(!isFormModalOpenPostAccount);
    onResetForm();
    onResetFormDetail();
  };

  const OnDelete = async (payment) => {
    const confirmed = window.confirm(
      payment?.paymentAddedToAccount === true
        ? "This payment is deposited to organization accounts. Deleting it will reverse the customer balance, account totals and journal entries. Are you sure you want to delete it?"
        : "Are you sure you want to delete This Payment?"
    );
    if (!confirmed) return;

    try {
      setLoading(true);

      const response = await httpService.post("/customerPayment/deletePayment", {
        id: payment.id,
      });

      await fetchCustomerPaymentsAndScheduleAndCustomerAccount();
      notifySuccess(response?.responseMessage || "Payment deleted", 4000);
    } catch (error) {
      notifyError(error.message, error.data, 4000);
    } finally {
      setLoading(false);
    }
  };

  const resetEditState = () => {
    setPayInstallment((prev) => ({
      ...prev,
      id: 0,
      receivedAmount: 0,
      paymentType: "CASH",
      serialNo: 0,
      customerPaymentDetails: [
        {
          amount: 0,
          paymentType: "CASH",
          chequeNo: null,
          chequeDate: null,
          customerPaymentReason: null,
          createdDate: new Date().toISOString().slice(0, 16),
        },
      ],
      organizationAccountDetails: [],
    }));
  };

  const closeEditModal = () => {
    setBackdrop(false);
    setIsEditModalOpen(false);
    setEditingPayment(null);
    resetEditState();
  };

  const onEditPayment = async (payment) => {
    try {
      setLoading(true);
      const response = await httpService.get(
        `/customerPayment/paymentDetails/${payment.id}`
      );
      const data = response?.data || {};
      const loadedPayment = data.payment || payment;
      const deposited = loadedPayment.paymentAddedToAccount === true;
      const toInputDate = (value) => (value ? value.slice(0, 16) : "");

      const details = (data.paymentDetails || []).map((detail) => ({
        amount: detail.amount,
        paymentType: detail.paymentType || "CASH",
        customerPaymentReason: detail.customerPaymentReason || "",
        chequeNo: detail.chequeNo || "",
        chequeDate: toInputDate(detail.chequeDate),
        createdDate: toInputDate(detail.createdDate),
      }));

      // Prefer allocations from the payment list item; fall back to the fresh details response
      const listAllocations = Array.isArray(payment?.organizationAccountDetails)
        ? payment.organizationAccountDetails
        : [];
      const sourceAllocations =
        listAllocations.length > 0
          ? listAllocations
          : data.organizationAccountDetails || [];

      const accounts = deposited
        ? sourceAllocations.map((account) => ({
            organizationAcctId: account.organizationAcctId,
            amount: account.amount,
            createdDate: toInputDate(account.createdDate),
          }))
        : [];

      setPayInstallment((prev) => ({
        ...prev,
        id: loadedPayment.id,
        customerPaymentDetails:
          details.length > 0
            ? details
            : [{ amount: 0, paymentType: "CASH", chequeNo: "", chequeDate: "" }],
        organizationAccountDetails: accounts,
      }));
      setEditingPayment(loadedPayment);
      setBackdrop(true);
      setIsEditModalOpen(true);
    } catch (error) {
      notifyError(error.message, error.data, 4000);
    } finally {
      setLoading(false);
    }
  };

  const handleEditSubmit = async () => {
    const deposited = editingPayment?.paymentAddedToAccount === true;
    const details = payInstallment.customerPaymentDetails || [];

    if (details.length === 0) {
      return notifyError(
        "Invalid Payment!",
        "At least one payment method is required",
        4000
      );
    }

    for (const detail of details) {
      if (!(parseFloat(detail.amount) > 0)) {
        return notifyError(
          "Invalid Amount!",
          "Each payment method amount should be greater than 0",
          4000
        );
      }
      if (!detail.paymentType) {
        return notifyError(
          "Invalid Payment Type!",
          "Please select a payment type for each method",
          4000
        );
      }
      if (
        detail.paymentType === "CHEQUE" &&
        (!detail.chequeNo || !detail.chequeDate)
      ) {
        return notifyError(
          "Cheque Details Required!",
          "Cheque number and cheque date are required for cheque payments",
          4000
        );
      }
    }

    const total = details.reduce((sum, d) => sum + parseFloat(d.amount), 0);
    const accounts = payInstallment.organizationAccountDetails || [];

    if (deposited) {
      if (accounts.length === 0) {
        return notifyError(
          "Account Allocation Required!",
          "Please allocate the payment to at least one organization account",
          4000
        );
      }
      for (const account of accounts) {
        if (!account.organizationAcctId) {
          return notifyError(
            "Account Required!",
            "Please select an account for each allocation",
            4000
          );
        }
        if (!(parseFloat(account.amount) > 0)) {
          return notifyError(
            "Invalid Amount!",
            "Each account allocation amount should be greater than 0",
            4000
          );
        }
      }
      const allocated = accounts.reduce(
        (sum, a) => sum + parseFloat(a.amount),
        0
      );
      if (Math.abs(allocated - total) > 0.009) {
        return notifyError(
          "Allocation Mismatch!",
          `Account allocations (${allocated}) must equal the payment total (${total})`,
          4000
        );
      }
    }

    const request = {
      id: editingPayment.id,
      customerPaymentDetails: details.map((detail) => {
        const isCheque = detail.paymentType === "CHEQUE";
        return {
          amount: parseFloat(detail.amount),
          paymentType: detail.paymentType,
          customerPaymentReason: detail.customerPaymentReason || null,
          chequeNo: isCheque ? detail.chequeNo : null,
          chequeDate: isCheque ? detail.chequeDate : null,
        };
      }),
    };

    if (deposited) {
      request.organizationAccountDetails = accounts.map((account) => ({
        organizationAcctId: Number(account.organizationAcctId),
        amount: parseFloat(account.amount),
      }));
    }

    setLoading(true);
    try {
      const response = await httpService.post(
        "/customerPayment/editPayment",
        request
      );
      notifySuccess(response?.responseMessage || "Payment updated", 4000);
      closeEditModal();
      await fetchCustomerPaymentsAndScheduleAndCustomerAccount();
    } catch (error) {
      notifyError(error.message, error.data, 4000);
    } finally {
      setLoading(false);
    }
  };

  const actions = [
    {
      icon: FaEye,
      onClick: handleDetailModal,
      title: "View Details",
      className: "text-green-600",
    },
    {
      icon: MdPrint,
      onClick: handlePrintSlip,
      title: "Print Slip",
      className: "text-green-600",
    },
    {
      icon: FaMoneyBillTrendUp,
      onClick: toggleModalFetch,
      title: "View Payments",
      className: "text-blue",
    },
    {
      icon: BsFillSave2Fill,
      onClick: toggleModalPostAccount,
      title: "Post In Account",
      className: "text-blue",
    },
    {
      icon: FaPen,
      onClick: onEditPayment,
      title: "Edit",
      className: "yellow",
    },
    {
      icon: FaTrashAlt,
      onClick: OnDelete,
      title: "Delete",
      className: "text-red-500",
    },
  ];

  const toggleModalDetail = () => {
    setBackdrop(!backdrop);
    setIsModalOpen(!isModalOpen);
  };

  const hasActiveFilters = Boolean(filterProject || selectedCustomerAccount);

  const handleSubmit = async () => {
    // Check if booking is complete
    if (bookingComplete) {
      return notifyError(
        "Booking Complete",
        "This booking is marked complete. No further payments are allowed.",
        4000
      );
    }

    const validAmount =
      payInstallment.receivedAmount > 0 ||
      payInstallment.customerPaymentDetails.some((detail) => detail.amount > 0);

    if (!validAmount || validAmount < 0) {
      return notifyError(
        "Invalid Amount!",
        "Amount should be greater than 0",
        4000
      );
    }

    payInstallment.id = selectedPayment.id;
    setLoading(true);
    try {
      let filterId = selectedCustomerAccount || customerAccountId;
      let customerObj = customerAccountList.find(
        (customer) => customer.accountId == filterId
      );

      let accountId = selectedCustomerAccount
        ? selectedCustomerAccount
        : customerAccountId;

      const orgAccountList = payInstallment.organizationAccountDetails?.map(
        (orgAccount) => {
          return {
            ...orgAccount,
            customerAccountId: accountId,
            customerPaymentId: selectedPayment.id,
            customerId: customerObj?.customerId,
          };
        }
      );

      payInstallment.organizationAccountDetails = orgAccountList;
      payInstallment.customerAccountId = filterId;

      const response = await httpService.post(
        `/customerPayment/payInstallment`,
        payInstallment
      );

      notifySuccess(response.responseMessage, 4000);
      await fetchCustomerPaymentsAndScheduleAndCustomerAccount();
      toggleModal();
    } catch (err) {
      notifyError(err.message, err.data, 4000);
    } finally {
      setLoading(false);
    }
  };

  const handlePostAccount = async () => {
    payInstallment.id = selectedPaymentPostAccount.id;
    setLoading(true);
    try {
      let filterId = selectedCustomerAccount || customerAccountId;
      let customerObj = customerAccountList.find(
        (customer) => customer.accountId == filterId
      );

      let accountId = selectedCustomerAccount
        ? selectedCustomerAccount
        : customerAccountId;

      const orgAccountList = payInstallment.organizationAccountDetails?.map(
        (orgAccount) => {
          return {
            ...orgAccount,
            customerAccountId: accountId,
            customerPaymentId: selectedPayment.id,
            customerId: customerObj?.customerId,
          };
        }
      );

      payInstallment.organizationAccountDetails = orgAccountList;
      payInstallment.customerAccountId = filterId;

      const response = await httpService.post(
        `/customerPayment/addPaymentToOrgAccount`,
        payInstallment
      );

      notifySuccess(response.responseMessage, 4000);
      await fetchCustomerPaymentsAndScheduleAndCustomerAccount();
      toggleModalPostAccount();
    } catch (err) {
      notifyError(err.message, err.data, 4000);
    } finally {
      setLoading(false);
    }
  };

  const onChangeForm = (e) => {
    const { name, value } = e.target;
    setPayInstallment((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const onChangeFormDetail = (e, index) => {
    const { name, value } = e.target;
    const updatedInstallmentDetail = [...payInstallment.customerPaymentDetails];
    updatedInstallmentDetail[index][name] = value;

    setPayInstallment((prev) => ({
      ...prev,
      customerPaymentDetails: updatedInstallmentDetail,
    }));
  };
  const onChangeAccountDetail = (e, index) => {
    const { name, value } = e.target;
    const updatedAccountDetail = [...payInstallment.organizationAccountDetails];
    updatedAccountDetail[index][name] = value;

    setPayInstallment((prev) => ({
      ...prev,
      organizationAccountDetails: updatedAccountDetail,
    }));
  };

  const onResetForm = () => {
    setPayInstallment((prev) => ({
      ...prev,
      id: 0,
      receivedAmount: 0,
      paymentType: "CASH",
      serialNo: 0,
      customerPaymentDetails: [{ amount: 0, paymentType: "CASH" }],
    }));
  };
  const onResetFormDetail = () => {
    setPayInstallment((prev) => ({
      ...prev,
      customerPaymentDetails: [
        {
          amount: 0,
          paymentType: "CASH",
          createdDate: new Date().toISOString().slice(0, 16),
        },
      ],
    }));
  };

  const onAddDetailRow = () => {
    const updatedInstallmentDetail = [
      ...payInstallment.customerPaymentDetails,
      {
        amount: 0,
        paymentType: "CASH",
        chequeNo: null,
        chequeDate: null,
        customerPaymentReason: null,
        createdDate: new Date().toISOString().slice(0, 16),
      },
    ];
    setPayInstallment({
      ...payInstallment,
      customerPaymentDetails: updatedInstallmentDetail,
    });
  };

  const onAddAccountRow = () => {
    const updatedAccountDetail = [
      ...payInstallment.organizationAccountDetails,
      {
        organizationAcctId: 0,
        transactionType: "DEBIT",
        amount: 0,
        comments: "",
        customerId: 0,
        customerPaymentId: 0,
        customerPaymentDetailId: 0,
        customerAccountId: 0,
        createdDate: new Date().toISOString().slice(0, 16),
      },
    ];

    setPayInstallment({
      ...payInstallment,
      organizationAccountDetails: updatedAccountDetail,
    });
  };

  const onRemoveDetailRow = (index) => {
    const updatedInstallmentDetail = [...payInstallment.customerPaymentDetails];
    updatedInstallmentDetail.splice(index, 1);
    setPayInstallment({
      ...payInstallment,
      customerPaymentDetails: updatedInstallmentDetail,
    });
  };
  const onRemoveAccountRow = (index) => {
    const updatedAccountDetail = [...payInstallment.organizationAccountDetails];
    updatedAccountDetail.splice(index, 1);
    setPayInstallment({
      ...payInstallment,
      organizationAccountDetails: updatedAccountDetail,
    });
  };

  const onPrintDetail = async (customerPaymentDetail) => {
    const customerPayment = customerPaymentList.find(
      (payment) => payment.id == customerPaymentDetail.customerPaymentId
    );

    const customer = customerAccountList.find(
      (custom) => custom.accountId == customerPayment.customerAccountId
    );

    if (customer.customerId) {
      const request = {
        customerId: customer.customerId,
        customerPaymentId: customerPayment.id,
      };
      const response = await httpService.post(
        `/customer/getFullDetailsByCustomerId`,
        request
      );
      if (response) {
        let data = {
          ...response.data,
          ...customerPayment,
        };

        const organization =
          JSON.parse(localStorage.getItem("organization")) || {};
        const formatedData = {
          orgTitle: organization?.name || "-",
          orgAddress: organization?.address || "-",
          orgContact: organization?.contactNo || "-",
          contactNo: data.customer?.contactNo || "-",
          customerName: data.customer?.customerName || "-",
          cnic: data.customer?.nationalId || "-",
          fatherHusbandName: data.customer?.guardianName || "-",
          address: data.customer?.customerAddress || "-",
          flatNo: data.customer?.unitSerial || "-",
          projectName: data.customer?.projectName || "-",
          floor: data.customer?.floorNo?.toString() || "-",
          type: data.customer?.unitType || "-",
          paymentType: data.payment?.paymentType || "-",
          amount: customerPaymentDetail?.amount || 0,
          receiptNo: data.payment?.id || "-",
          createdAt: data.payment?.createdDate || "-",
          customerPaymentDetails: [customerPaymentDetail],
        };

     

        const win = window.open("", "_blank");
        const printContent = generateReceiptHTML(formatedData); // 👈 generate HTML string
        win.document.write(printContent);
        win.document.close();
        win.focus();
        setTimeout(() => win.print(), 500); // slight delay to render
      }
    }
  };

  return (
    <>
      <DynamicDetailsModal
        isOpen={isModalOpen}
        onClose={toggleModalDetail}
        data={selectedPayment}
        title="Customer Details"
      />
      {customerAccount != null ? (
        <PaymentModalAdd
          selectedPayment={customerAccount}
          isOpen={isFormModalOpen}
          onClose={toggleModal}
          formTitle="Installment Payment Form"
          fields={payInstallment}
          onChangeForm={onChangeForm}
          onChangeFormDetail={onChangeFormDetail}
          onChangeAccountDetail={onChangeAccountDetail}
          onAddDetailRow={onAddDetailRow}
          onAddAccountRow={onAddAccountRow}
          onRemoveDetailRow={onRemoveDetailRow}
          onRemoveAccountRow={onRemoveAccountRow}
          onPrintDetail={onPrintDetail}
          onSubmit={handleSubmit}
        />
      ) : (
        <></>
      )}

      {isEditModalOpen && editingPayment != null && (
        <PaymentModalAdd
          selectedPayment={customerAccount}
          editMode
          editPayment={editingPayment}
          showAccountSection={editingPayment.paymentAddedToAccount === true}
          isOpen={isEditModalOpen}
          onClose={closeEditModal}
          formTitle="Edit Payment Form"
          fields={payInstallment}
          onChangeForm={onChangeForm}
          onChangeFormDetail={onChangeFormDetail}
          onChangeAccountDetail={onChangeAccountDetail}
          onAddDetailRow={onAddDetailRow}
          onAddAccountRow={onAddAccountRow}
          onRemoveDetailRow={onRemoveDetailRow}
          onRemoveAccountRow={onRemoveAccountRow}
          onPrintDetail={onPrintDetail}
          onSubmit={handleEditSubmit}
        />
      )}

      {selectedPaymentPostAccount != null ? (
        <PaymentModalPostAccount
          selectedPayment={selectedPaymentPostAccount}
          isOpen={isFormModalOpenPostAccount}
          onClose={toggleModalPostAccount}
          formTitle="Post In Account Form"
          fields={payInstallment}
          onChangeForm={onChangeForm}
          onChangeFormDetail={onChangeFormDetail}
          onChangeAccountDetail={onChangeAccountDetail}
          onAddDetailRow={onAddDetailRow}
          onAddAccountRow={onAddAccountRow}
          onRemoveDetailRow={onRemoveDetailRow}
          onRemoveAccountRow={onRemoveAccountRow}
          onPrintDetail={onPrintDetail}
          onSubmit={handlePostAccount}
        />
      ) : (
        <></>
      )}

      {selectedPaymentFetch != null ? (
        <PaymentModalFetch
          selectedPayment={selectedPaymentFetch}
          isOpen={isFormModalOpenFetch}
          onClose={toggleModalFetch}
          formTitle="Installment Payment Detail"
          fields={payInstallment}
          onChangeForm={onChangeForm}
          onChangeFormDetail={onChangeFormDetail}
          onChangeAccountDetail={onChangeAccountDetail}
          onAddDetailRow={onAddDetailRow}
          onAddAccountRow={onAddAccountRow}
          onRemoveDetailRow={onRemoveDetailRow}
          onRemoveAccountRow={onRemoveAccountRow}
          onPrintDetail={onPrintDetail}
          onSubmit={handleSubmit}
        />
      ) : (
        <></>
      )}

      <div className="container mx-auto p-4">
        <div className="booking-filter-shell">
          <div className="booking-filter-header">
            <div>
              <h4 className="booking-filter-title">
                <FaFilter className="booking-filter-title-icon" />
                Filter Customer Payments
              </h4>
              <p className="booking-filter-subtitle">
                Choose project and account to view payment history and actions.
              </p>
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="booking-filter-clear-btn"
              >
                <RxCross2 className="booking-filter-clear-icon" />
                Clear Filters
              </button>
            )}
          </div>

          <div className="booking-filter-grid">
            <div className="booking-filter-field">
              <label className="booking-filter-label">Project</label>
              <select
                value={filterProject}
                onChange={(e) => changeSelectedProjected(e.target.value)}
                className="booking-filter-select"
              >
                <option value="">All Projects</option>
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="booking-filter-field">
              <label className="booking-filter-label">Customer Account</label>
              <select
                value={selectedCustomerAccount || ""}
                onChange={(e) => changeCustomerAccount(e.target.value)}
                className="booking-filter-select"
              >
                <option value="">Select Account</option>
                {customerAccountList.map((account) => (
                  <option key={account.accountId} value={account.accountId}>
                    {account.customerName} - {account.unitSerial}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Booking Complete Warning Banner */}
      {bookingComplete && customerAccount && (
        <div className="container mx-auto px-4">
          <div className="bg-yellow-100 border-l-4 border-yellow-500 text-yellow-700 p-4 rounded shadow-md mb-4">
            <div className="flex items-center">
              <svg className="w-6 h-6 mr-3" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
              </svg>
              <div>
                <p className="font-bold">Booking Complete</p>
                <p className="text-sm">This booking is marked as complete. No further payments are allowed.</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Dynamic Table */}
      <div className="container mx-auto p-4">
        {/* Month-wise Table */}
        <div className="schedule-table-section">
          <h2>📆 Payment Schedule Breakdown</h2>
          <table className="schedule-table">
            <thead>
              <tr>
                <th>S No.</th>
                <th>Description</th>
                <th>Amount</th>
                <th>Balance Amount</th>
              </tr>
            </thead>
            <tbody>
              {scheduleBreakdown.length > 0 ? (
                <>
                  {scheduleBreakdown.map((breakdown, index) => (
                    <tr>
                      <td>{index + 1}</td>
                      <td>{breakdown.description}</td>
                      <td>{parseFloat(breakdown.amount).toLocaleString()}</td>
                      <td>
                        {parseFloat(breakdown.remaining).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </>
              ) : (
                <></>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="container mx-auto px-5">
        <div className="flex flex-wrap g-3 justify-center items-center">
          <div className="lg:w-3/12 pr-3">
            <Card
              props={{
                statSubtitle: "Total Amount",
                statTitle: customerAccount?.totalAmount,
                statIconName: "far fa-chart-bar",
                statIconColor: "bg-red-500",
              }}
            />
          </div>
          <div className="lg:w-3/12 pl-3">
            <Card
              props={{
                statSubtitle: "Total Paid Amount",
                statTitle: customerAccount?.totalPaidAmount,
                statIconName: "far fa-chart-bar",
                statIconColor: "bg-red-500",
              }}
            />
          </div>
          <div className="lg:w-3/12 pl-3">
            <Card
              props={{
                statSubtitle: "Total Balance Amount",
                statTitle: customerAccount?.totalBalanceAmount,
                statIconName: "far fa-chart-bar",
                statIconColor: "bg-red-500",
              }}
            />
          </div>
        </div>
      </div>

      <div className="container mx-auto p-4">
        <DynamicTableComponent
          fetchDataFunction={fetchCustomerPaymentsAndScheduleAndCustomerAccount}
          setPage={setPage}
          setPageSize={setPageSize}
          page={page}
          data={customerPaymentList}
          columns={tableColumns} // You need to define the columns for the table
          pageSize={pageSize}
          totalPages={totalPages}
          totalElements={totalElements}
          loading={loading}
          actions={actions}
          title={customerName ? customerName + " - Payments" : ""}
          firstButton={{
            icon: BsFillSave2Fill,
            onClick: handlePaymentModalAdd,
            title: "Payment",
            className: "bg-emerald-500",
          }}
        />
      </div>
    </>
  );
}
