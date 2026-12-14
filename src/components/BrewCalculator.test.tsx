import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BrewCalculator } from "./BrewCalculator";

afterEach(cleanup);

function setup() {
  const user = userEvent.setup();
  render(<BrewCalculator />);
  const result = () => screen.getByTestId("brew-result").textContent ?? "";
  async function typeAmount(text: string) {
    const input = screen.getByRole("textbox");
    await user.clear(input);
    if (text !== "") await user.type(input, text);
  }
  return { user, result, typeAmount };
}

describe("C-5: a home brewer can follow the result", () => {
  it("pour-over 250 ml shows 18 g coffee and 286 g water, each labelled", async () => {
    const { user, result, typeAmount } = setup();
    await user.click(screen.getByLabelText("Pour-over"));
    await typeAmount("250");
    expect(result()).toContain("Coffee: 18 g");
    expect(result()).toContain("Water to pour: 286 g (286 ml)");
    expect(result()).not.toMatch(/\d\.\d/);
  });

  it("French press 500 ml shows 42 g coffee and 583 g water", async () => {
    const { user, result, typeAmount } = setup();
    await user.click(screen.getByLabelText("French press"));
    await typeAmount("500");
    expect(result()).toContain("Coffee: 42 g");
    expect(result()).toContain("Water to pour: 583 g");
  });
});

describe("C-2: espresso asks for shots and hides water to pour", () => {
  it("switches the input label to shots and shows dose and yield for 2 shots", async () => {
    const { user, result, typeAmount } = setup();
    expect(screen.queryByLabelText(/\(ml\)/)).not.toBeNull();
    await user.click(screen.getByLabelText("Espresso"));
    expect(screen.queryByLabelText(/How many shots/)).not.toBeNull();
    expect(screen.queryByLabelText(/\(ml\)/)).toBeNull();
    await typeAmount("2");
    expect(result()).toContain("Coffee: 36 g");
    expect(result()).toContain("In the cup: 72 g of espresso");
    expect(result()).not.toMatch(/water/i);
  });
});

describe("C-3: bad input shows a message and no numbers", () => {
  const cases: Array<[string, RegExp]> = [
    ["0", /at least 50 ml/],
    ["-5", /at least 50 ml/],
    ["abc", /digits only/],
    ["", /Type an amount/],
    ["5000", /at most 1500 ml/],
    ["250.5", /whole number/],
  ];
  for (const [input, message] of cases) {
    it(`pour-over ${JSON.stringify(input)} shows a message`, async () => {
      const { result, typeAmount } = setup();
      await typeAmount(input);
      expect(result()).toMatch(message);
      expect(result()).not.toMatch(/Coffee|Water|NaN|Infinity/);
    });
  }

  it("espresso 5 shots shows a message", async () => {
    const { user, result, typeAmount } = setup();
    await user.click(screen.getByLabelText("Espresso"));
    await typeAmount("5");
    expect(result()).toContain("Type at most 4 shots.");
    expect(result()).not.toMatch(/Coffee|NaN/);
  });

  it("espresso 0 shots says at least 1 shot", async () => {
    const { user, result, typeAmount } = setup();
    await user.click(screen.getByLabelText("Espresso"));
    await typeAmount("0");
    expect(result()).toContain("Type at least 1 shot.");
  });

  it("pasted text shows a message", async () => {
    const { user, result } = setup();
    const input = screen.getByRole("textbox");
    await user.clear(input);
    await user.click(input);
    await user.paste("two hundred ml");
    expect(result()).toMatch(/digits only/);
    expect(result()).not.toMatch(/Coffee|NaN/);
  });
});
