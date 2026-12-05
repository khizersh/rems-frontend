import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { MainContext } from "context/MainContext.js";
import httpService from "../../../../utility/httpService.js";
import CustomerList from "./CustomerList.js";

jest.mock("../../../../utility/httpService.js", () => ({
  get: jest.fn(),
  post: jest.fn(),
}));

jest.mock("react-router-dom/cjs/react-router-dom.min.js", () => ({
  useLocation: () => ({ search: "" }),
  useHistory: () => ({ push: jest.fn() }),
}));

jest.mock("components/CustomerComponents/DynamicModal.js", () => () => null);
jest.mock("../../../../components/table/DynamicTableComponent.js", () => {
  const React = require("react");
  return ({ data, actions }) => (
    <div>
      {data.map((customer) =>
        actions.map((action) => (
          <button key={`${customer.customerId}-${action.title}`} onClick={() => action.onClick(customer)}>
            {action.title}
          </button>
        ))
      )}
    </div>
  );
});

describe("customer credential copying", () => {
  let container;
  let root;
  let notifyError;
  let notifySuccess;
  let writeText;
  let originalClipboard;

  const renderCustomer = async (customer) => {
    httpService.get.mockResolvedValue({ data: [] });
    httpService.post.mockResolvedValue({
      data: { content: [customer], totalPages: 1, totalElements: 1 },
    });
    await act(async () => {
      root.render(
        <MainContext.Provider
          value={{
            loading: false,
            backdrop: false,
            setBackdrop: jest.fn(),
            setLoading: jest.fn(),
            notifyError,
            notifySuccess,
          }}
        >
          <CustomerList />
        </MainContext.Provider>
      );
    });
    httpService.post.mockClear();
  };

  const clickCopy = async () => {
    const button = Array.from(container.querySelectorAll("button")).find(
      (element) => element.textContent === "Copy Credentials"
    );
    expect(button).toBeDefined();
    await act(async () => {
      button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
  };

  beforeEach(() => {
    global.IS_REACT_ACT_ENVIRONMENT = true;
    jest.clearAllMocks();
    localStorage.setItem("organization", JSON.stringify({ organizationId: 1 }));
    originalClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    writeText = jest.fn().mockResolvedValue();
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    notifyError = jest.fn();
    notifySuccess = jest.fn();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    localStorage.removeItem("organization");
    if (originalClipboard) {
      Object.defineProperty(navigator, "clipboard", originalClipboard);
    } else {
      delete navigator.clipboard;
    }
    delete global.IS_REACT_ACT_ENVIRONMENT;
  });

  it("copies the portal and customer credentials without sending an email request", async () => {
    await renderCustomer({ customerId: 1, username: "test-user", password: "test-password" });
    await clickCopy();

    expect(writeText).toHaveBeenCalledWith(
      "Portal: https://portal.propertydhoondo.com/\nUsername: test-user\nPassword: test-password"
    );
    expect(httpService.post).not.toHaveBeenCalled();
    expect(notifySuccess).toHaveBeenCalledWith("Customer credentials copied to clipboard.", 4000);
    expect(notifyError).not.toHaveBeenCalled();
  });

  it("reports missing credentials instead of copying incomplete data", async () => {
    await renderCustomer({ customerId: 1, username: "test-user", password: null });
    await clickCopy();

    expect(writeText).not.toHaveBeenCalled();
    expect(httpService.post).not.toHaveBeenCalled();
    expect(notifyError).toHaveBeenCalledWith(
      "Customer credentials are unavailable.",
      expect.any(String),
      4000
    );
  });

  it("reports clipboard permission failures without claiming success", async () => {
    writeText.mockRejectedValue(new Error("Permission denied"));
    await renderCustomer({ customerId: 1, username: "test-user", password: "test-password" });
    await clickCopy();

    expect(notifySuccess).not.toHaveBeenCalled();
    expect(notifyError).toHaveBeenCalledWith(
      "Failed to copy customer credentials.",
      expect.any(String),
      4000
    );
    expect(httpService.post).not.toHaveBeenCalled();
  });

  it("reports when the clipboard API is unavailable", async () => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
    await renderCustomer({ customerId: 1, username: "test-user", password: "test-password" });
    await clickCopy();

    expect(notifySuccess).not.toHaveBeenCalled();
    expect(notifyError).toHaveBeenCalledWith(
      "Clipboard access is unavailable.",
      expect.any(String),
      4000
    );
    expect(httpService.post).not.toHaveBeenCalled();
  });
});
