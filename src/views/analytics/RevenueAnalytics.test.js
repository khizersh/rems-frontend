import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { MainContext } from "context/MainContext.js";
import httpService from "../../utility/httpService.js";
import RevenueAnalytics from "./RevenueAnalytics.js";

jest.mock("../../utility/httpService.js", () => ({
  get: jest.fn(),
  post: jest.fn(),
}));

jest.mock("components/CustomerComponents/LineChartDynamic.js", () => () => null);
jest.mock("components/CustomerComponents/DynamicModal.js", () => () => null);
jest.mock("../../components/table/DynamicTableComponentDateRange.js", () => {
  const React = require("react");
  const DateRangePicker = require("components/CustomerComponents/DateRangePicker.js").default;
  return ({ startDate, endDate, onChangeDate, setPage }) => (
    <div>
      <button onClick={() => setPage(2)}>Go to page 3</button>
      <DateRangePicker startDate={startDate} endDate={endDate} onChange={onChangeDate} />
    </div>
  );
});

describe("cash-flow date range", () => {
  let container;
  let root;

  beforeEach(async () => {
    global.IS_REACT_ACT_ENVIRONMENT = true;
    jest.clearAllMocks();
    localStorage.setItem("organization", JSON.stringify({ organizationId: 1 }));
    httpService.get.mockResolvedValue({ data: [] });
    httpService.post.mockImplementation((url) =>
      Promise.resolve({
        data: url.endsWith("/activity")
          ? { content: [], totalPages: 0, totalElements: 0 }
          : { period: {}, currentBalances: {}, accounts: [], monthly: [], limitations: [] },
      })
    );
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root.render(
        <MainContext.Provider value={{ notifyError: jest.fn() }}>
          <RevenueAnalytics />
        </MainContext.Provider>
      );
    });
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    localStorage.removeItem("organization");
    delete global.IS_REACT_ACT_ENVIRONMENT;
  });

  const click = async (element) => {
    expect(element).not.toBeNull();
    await act(async () => {
      element.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
  };

  const selectRange = async (pickerIndex, startDay, endDay) => {
    const inputs = container.querySelectorAll(".react-datepicker__input-container input");
    await click(inputs[pickerIndex]);
    await click(document.querySelector(
      `.react-datepicker__day--0${String(startDay).padStart(2, "0")}:not(.react-datepicker__day--outside-month)`
    ));
    await click(document.querySelector(
      `.react-datepicker__day--0${String(endDay).padStart(2, "0")}:not(.react-datepicker__day--outside-month)`
    ));
  };

  it("applies only complete ranges from either picker and resets activity pagination", async () => {
    const initialStart = new Date();
    initialStart.setDate(initialStart.getDate() - 7);
    const month = initialStart.getMonth() + 1;
    const year = initialStart.getFullYear();

    await click(Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent === "Go to page 3"
    ));
    expect(httpService.post.mock.calls.filter(([url]) => url.endsWith("/activity")).pop()[1].page).toBe(2);
    httpService.post.mockClear();

    const inputs = container.querySelectorAll(".react-datepicker__input-container input");
    await click(inputs[0]);
    await click(document.querySelector(".react-datepicker__day--005:not(.react-datepicker__day--outside-month)"));
    expect(httpService.post).not.toHaveBeenCalled();
    expect(inputs[0].value).toContain("05");

    await click(document.querySelector(".react-datepicker__day--010:not(.react-datepicker__day--outside-month)"));
    const overviewRequest = httpService.post.mock.calls.find(([url]) => url.endsWith("/overview"))[1];
    const activityRequest = httpService.post.mock.calls.find(([url]) => url.endsWith("/activity"))[1];
    expect(overviewRequest).toMatchObject({ startDate: `5-${month}-${year}`, endDate: `10-${month}-${year}` });
    expect(activityRequest).toMatchObject({ startDate: `5-${month}-${year}`, endDate: `10-${month}-${year}`, page: 0 });
    expect(inputs[0].value).toBe(inputs[1].value);

    httpService.post.mockClear();
    await selectRange(1, 15, 20);
    expect(httpService.post.mock.calls.find(([url]) => url.endsWith("/overview"))[1]).toMatchObject({
      startDate: `15-${month}-${year}`,
      endDate: `20-${month}-${year}`,
    });
    expect(inputs[0].value).toBe(inputs[1].value);

    httpService.post.mockClear();
    await click(container.querySelector(".cash-flow-date-filter .react-datepicker__close-icon"));
    expect(httpService.post).not.toHaveBeenCalled();
    expect(inputs[0].value).toBe("");
    expect(inputs[1].value).toBe("");
    expect(container.textContent).toContain("Select both dates to update the report.");

    const today = new Date();
    await selectRange(0, 12, 12);
    expect(httpService.post.mock.calls.find(([url]) => url.endsWith("/activity"))[1]).toMatchObject({
      startDate: `12-${today.getMonth() + 1}-${today.getFullYear()}`,
      endDate: `12-${today.getMonth() + 1}-${today.getFullYear()}`,
      page: 0,
    });
  });
});
