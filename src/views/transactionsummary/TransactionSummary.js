import React, { useEffect, useState, useContext } from "react";
import httpService from "../../utility/httpService.js";
import { MainContext } from "context/MainContext.js";
import DynamicDetailsModal from "components/CustomerComponents/DynamicModal.js";
import { FaEye } from "react-icons/fa";
import DynamicTableComponentDateRange from "../../components/table/DynamicTableComponentDateRange.js";
import { MdPrint } from "react-icons/md";

const nullableValue = (value) => (value === null || value === undefined || value === "" ? "—" : value);

const getTransactionLabel = (transaction) => {
  if (transaction?.transactionType === "CREDIT" || transaction?.direction === "NONE") {
    return "Vendor Credit";
  }
  if (transaction?.direction === "IN") return "Received";
  if (transaction?.direction === "OUT") return "Paid";
  return "Unknown direction";
};

const getTransactionDirection = (transaction) => {
  if (transaction?.transactionType === "CREDIT" || transaction?.direction === "NONE") {
    return "NONE";
  }
  return transaction?.direction || "UNKNOWN";
};

const getAccountDisplay = (transaction) => {
  if (transaction?.accountName) return transaction.accountName;
  if (transaction?.vendorAccountName) {
    return `Vendor: ${transaction.vendorAccountName} (No organization account assigned)`;
  }
  return "—";
};

const formatDateForReport = (date) =>
  `${date.getDate()}-${date.getMonth() + 1}-${date.getFullYear()}`;

export default function TransactionSummary() {
  const {
    loading,
    backdrop,
    setBackdrop,
    setLoading,
    notifyError,
  } = useContext(MainContext);
  const [isModalOpenAccount, setIsModalOpenAccount] = useState(false);
  const [selectedCustomerAccount, setSelectedCustomerAccount] = useState({});
  const [accounts, setAccounts] = useState([]);
  const [accountDetailList, setAccountDetailList] = useState([]);
  const [dateRange, setDateRange] = useState([null, null]);
  const [filteredId, setFilteredId] = useState("");
  const [pageSize, setPageSize] = useState(10);
  const [accountDetailRequest, setAccountDetailRequest] = useState({
    organizationId: 0,
    startDate: null,
    endDate: null,
    filteredId: null,
    transactionType: "DEBIT_CREDIT",
    filteredBy: "all",
    page: 0,
    size: 0,
    sortBy: "createdDate",
    sortDir: "desc",
  });

  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [startDate, endDate] = dateRange;

  const buildReportRequest = (accountId = filteredId) => {
    const organization = JSON.parse(localStorage.getItem("organization")) || {};
    return {
      ...accountDetailRequest,
      organizationId: organization.organizationId,
      startDate:
        accountDetailRequest.startDate || formatDateForReport(new Date()),
      endDate:
        accountDetailRequest.endDate || formatDateForReport(new Date()),
      filteredBy: accountId ? "account" : "all",
      ...(accountId ? { filteredId: Number(accountId) } : { filteredId: null }),
      size: pageSize,
      page,
    };
  };

  const fetchOrgAccountDetails = async () => {
    try {
      setLoading(true);
      const request = buildReportRequest();
      const response = await httpService.post(
        `/organizationAccount/getAccountDetailByDateRange`,
        request,
      );

      setTotalElements(response.data?.totalElements || 0);
      setTotalPages(response.data?.totalPages || 0);
      setAccountDetailList(response.data?.content || []);
    } catch (err) {
      notifyError(err.message || "Failed to load transaction summary.", err.data || "", 4000);
    } finally {
      setLoading(false);
    }
  };

  const handleDateRangeChange = (update) => {
    setDateRange(update);
    if (update[0] != null && update[1] != null) {
      const startingDate = formatDateForReport(update[0]);
      const endingDate = formatDateForReport(update[1]);
      setAccountDetailRequest((previous) => ({
        ...previous,
        startDate: startingDate,
        endDate: endingDate,
      }));
      setPage(0);
    } else if (update[0] == null && update[1] == null) {
      setAccountDetailRequest((previous) => ({
        ...previous,
        startDate: null,
        endDate: null,
      }));
      setPage(0);
    }
  };

  useEffect(() => {
    fetchAccounts();
  }, []);

  useEffect(() => {
    fetchOrgAccountDetails();
  }, [filteredId, accountDetailRequest, page, pageSize]);

  const fetchAccounts = async () => {
    try {
      const sidebarData =
        JSON.parse(localStorage.getItem("organization")) || null;
      if (sidebarData) {
        const response = await httpService.get(
          `/organizationAccount/getAccountByOrgId/${sidebarData.organizationId}`,
        );
        setAccounts(response.data || []);
      }
    } catch (err) {
      notifyError(err.message || "Failed to load accounts.", err.data || "", 4000);
    }
  };

  const changeSelectedAccount = (account) => {
    setFilteredId(account);
    setPage(0);
  };

  const tableColumns = [
    {
      header: "Account",
      field: "accountName",
      render: (value, transaction) => (
        <span>
          {getAccountDisplay(transaction)}
          {!transaction?.accountName && transaction?.vendorAccountName && (
            <span className="ml-1 rounded bg-purple-100 px-2 py-0.5 text-xs font-medium text-purple-700">
              Vendor
            </span>
          )}
        </span>
      ),
    },
    {
      header: "Direction",
      field: "transactionType",
      render: (value, transaction) => {
        const direction = getTransactionDirection(transaction);
        const color =
          direction === "IN"
            ? "text-green-600"
            : direction === "OUT"
            ? "text-red-600"
            : direction === "NONE"
            ? "text-purple-700"
            : "text-gray-600";
        return (
          <span className={`font-semibold ${color}`}>
            {direction === "IN" && <i className="fas fa-arrow-down mr-1"></i>}
            {direction === "OUT" && <i className="fas fa-arrow-up mr-1"></i>}
            {getTransactionLabel(transaction)}
          </span>
        );
      },
    },
    { header: "Amount", field: "amount", render: (value) => nullableValue(value) },
    { header: "Comments", field: "comments", render: (value) => nullableValue(value) },
    { header: "Project", field: "projectName", render: (value) => nullableValue(value) },
    { header: "Customer", field: "customerName", render: (value) => nullableValue(value) },
    { header: "Unit", field: "unitSerialNo", render: (value) => nullableValue(value) },
    { header: "Created Date", field: "createdDate", render: (value) => nullableValue(value) },
  ];

  const handlePrint = async () => {
    setLoading(true);

    try {
      const organization =
        JSON.parse(localStorage.getItem("organization")) || {};
      if (organization) {
        const response = await httpService.post(
          `/organizationAccount/getAccountDetailByDateRangePrint`,
          buildReportRequest(),
        );

        const transactions = response.data || [];
        const totals = transactions.reduce(
          (result, transaction) => {
            const amount = Number(transaction.amount || 0);
            const direction = getTransactionDirection(transaction);
            if (direction === "IN") result.received += amount;
            if (direction === "OUT") result.paid += amount;
            if (getTransactionLabel(transaction) === "Vendor Credit") {
              result.vendorCredit += amount;
            }
            return result;
          },
          { received: 0, paid: 0, vendorCredit: 0 }
        );

        const html = generateOrganizationLedgerHTML({
          transactions,
          organization,
          totals,
        });

        const win = window.open("", "_blank");
        if (!win) {
          throw new Error("Please allow pop-ups to print the report.");
        }
        win.document.write(html);
        win.document.close();
        win.focus();
        setTimeout(() => win.print(), 500); // slight delay to render
      }
    } catch (err) {
      notifyError(err.message || "Failed to print transaction summary.", err.data || "", 4000);
    } finally {
      setLoading(false);
    }
  };

  const generateOrganizationLedgerHTML = (input) => {
    const formattedDate = new Date().toLocaleString();
    const escapeHtml = (value) =>
      String(nullableValue(value))
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");

    return `
  <html>
    <head>
      <title>Organization Ledger</title>
      <style>
        body { font-family: Arial, sans-serif; font-size: 14px; margin: 20px; }
        .ledger-container { width: 800px; margin: auto; }
        .header { text-align: center; }
        .header h2 { margin: 0; font-size: 20px; }
        .header p { margin: 0; font-size: 12px; }
        .ledger-title { font-weight: bold; font-size: 16px; background: #000; color: #fff; padding: 5px; display: inline-block; margin: 10px 0; }
        table { width: 100%; border-collapse: collapse; margin-top: 20px; }
        th, td { border: 1px solid black; padding: 8px; text-align: left; font-size: 13px; }
        .footer { margin-top: 30px; border-top: 1px solid black; }
        .signature { text-align: right; margin-top: 50px; }
      </style>
    </head>
    <body>
      <div class="ledger-container">
        <div class="header">
          <h2>${escapeHtml(input.organization?.name)}</h2>
          <p>${escapeHtml(input.organization?.address)}</p>
          <p>${escapeHtml(input.organization?.contactNo)}</p>
          <div class="ledger-title">ORGANIZATION ACCOUNT LEDGER</div>
        </div>

        <div>
          <p><strong>Total Received:</strong> ${input.totals.received.toLocaleString()}</p>
          <p><strong>Total Paid:</strong> ${input.totals.paid.toLocaleString()}</p>
          <p><strong>Total Vendor Credit:</strong> ${input.totals.vendorCredit.toLocaleString()}</p>
          <p><strong>Ledger Date:</strong> ${formattedDate}</p>
        </div>

        <table>
          <thead>
            <tr>
              <th>Sr#</th>
              <th>Account / Vendor</th>
              <th>Direction</th>
              <th>Amount</th>
              <th>Narration</th>
              <th>Date</th>
              <th>Created By</th>
            </tr>
          </thead>
          <tbody>
            ${input.transactions
              .map((detail, ind) => {
                const direction = getTransactionDirection(detail);
                const arrow =
                  direction === "IN" ? "↓ " : direction === "OUT" ? "↑ " : "";
                return `
                  <tr>
                    <td>${ind + 1}</td>
                    <td>${escapeHtml(getAccountDisplay(detail))}</td>
                    <td>${arrow}${escapeHtml(getTransactionLabel(detail))}</td>
                    <td>${Number(detail.amount || 0).toLocaleString()}</td>
                    <td>${escapeHtml(detail.comments)}</td>
                    <td>${escapeHtml(detail.createdDate ? detail.createdDate.split("T")[0] : "—")}</td>
                    <td>${escapeHtml(detail.createdBy)}</td>
                  </tr>
                `;
              })
              .join("")}
          </tbody>
        </table>

        <div class="footer">
          <p><strong>Print Date:</strong> ${formattedDate}</p>
        </div>
      </div>
    </body>
  </html>
  `;
  };

  const toggleModalAccount = () => {
    setBackdrop(!backdrop);
    setIsModalOpenAccount(!isModalOpenAccount);
  };

  const handleDetailModal = (data) => {
    const formattedAccountInfo = {
      "Transaction Info": {
        "Account / Vendor": getAccountDisplay(data),
        "Organization Account Assigned": data?.vendorAccountName
          ? data?.accountName
            ? "Yes"
            : "No"
          : "—",
        Direction: getTransactionLabel(data),
        "Report Category": nullableValue(data?.transactionType),
        Amount: nullableValue(data?.amount),
        Comments: nullableValue(data?.comments),
        "Project Name": nullableValue(data?.projectName),
        "Customer Name": nullableValue(data?.customerName),
        "Unit Serial No": nullableValue(data?.unitSerialNo),
      },
      "Audit Info": {
        "Created By": nullableValue(data?.createdBy),
        "Updated By": nullableValue(data?.updatedBy),
        "Created Date": nullableValue(data?.createdDate),
        "Updated Date": nullableValue(data?.updatedDate),
      },
    };

    setSelectedCustomerAccount(formattedAccountInfo);
    toggleModalAccount();
  };

  const TRANSACTION_TYPES = [
    { title: "ALL TYPES", value: "DEBIT_CREDIT" },
    { title: "PAID / RECEIVED", value: "DEBIT" },
    { title: "VENDOR CREDIT", value: "CREDIT" },
  ];

  const onChangeType = (type) => {
    setAccountDetailRequest((previous) => ({ ...previous, transactionType: type }));
    setPage(0);
  };

  return (
    <>
      <DynamicDetailsModal
        isOpen={isModalOpenAccount}
        onClose={toggleModalAccount}
        data={selectedCustomerAccount}
        title="Account Details"
      />
      <div className="container mx-auto p-4">
        <div className="w-full sm:mb-0">
          <div className="bg-white shadow-lg flex flex-wrap py-3 md:justify-content-between">
            <div className="  p-5 rounded-12 lg:w-4/12 md:w-6/12 sm:w-12/12">
              <label className="block text-sm font-medium mb-1 ">
                Select Account
              </label>
              <select
                value={filteredId}
                onChange={(e) => changeSelectedAccount(e.target.value)}
                className="border rounded-lg px-3 py-2 w-full"
              >
                <option value="">All Accounts</option>
                {accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name} - {account.bankName}
                  </option>
                ))}
              </select>
            </div>
            <div className=" p-5 rounded-12 lg:w-4/12 md:w-6/12 sm:w-12/12">
              <label className="block text-sm font-medium mb-1 ">
                Select Type
              </label>
              <select
                value={accountDetailRequest.transactionType}
                onChange={(e) => onChangeType(e.target.value)}
                className="border rounded-lg px-3 py-2 w-full"
              >
                {TRANSACTION_TYPES.map((type) => (
                  <option key={type.value} value={type.value}>
                    {type.title}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>

      <div className="container mx-auto p-4">
        {!loading &&
          accountDetailList.length === 0 &&
          filteredId &&
          accountDetailRequest.transactionType === "CREDIT" && (
          <div className="mb-3 rounded-lg border border-purple-200 bg-purple-50 p-4 text-sm text-purple-800">
            Vendor credit is not assigned to a bank or cash account. Select All Accounts to view vendor credit transactions.
          </div>
        )}
        <DynamicTableComponentDateRange
          fetchDataFunction={fetchOrgAccountDetails}
          setPage={setPage}
          page={page}
          setPageSize={setPageSize}
          data={accountDetailList}
          getRowKey={(transaction) =>
            `${transaction.source ?? ""}-${transaction.sourceId ?? ""}-${transaction.transactionType ?? ""}`
          }
          columns={tableColumns}
          pageSize={pageSize}
          totalPages={totalPages}
          totalElements={totalElements}
          loading={loading}
          title="Transaction Summary"
          actions={[
            {
              icon: FaEye,
              onClick: handleDetailModal,
              title: "View Details",
              className: "text-green-600",
            },
          ]}
          onChangeDate={handleDateRangeChange}
          startDate={startDate}
          endDate={endDate}
          changeTransactionType={null}
          selectTransactionType={null}
          firstButton={{
            icon: MdPrint,
            onClick: handlePrint,
            title: "Print Report",
            className: "bg-emerald-500",
          }}
        />
      </div>
    </>
  );
}
