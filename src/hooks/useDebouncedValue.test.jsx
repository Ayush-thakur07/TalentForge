import { expect, jest, test } from "@jest/globals";
import { act, renderHook } from "@testing-library/react";
import useDebouncedValue from "./useDebouncedValue";

test("publishes the latest value after the debounce delay", () => {
  jest.useFakeTimers();
  const { result, rerender, unmount } = renderHook(
    ({ value }) => useDebouncedValue(value, 300),
    { initialProps: { value: "first" } }
  );

  rerender({ value: "latest" });
  act(() => jest.advanceTimersByTime(299));
  expect(result.current).toBe("first");

  act(() => jest.advanceTimersByTime(1));
  expect(result.current).toBe("latest");

  unmount();
  jest.useRealTimers();
});
