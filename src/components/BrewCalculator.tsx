import { useId, useState } from "react";
import { calculate, METHODS, RECIPES, type Method, type RefusalReason } from "./brew";

// All user-facing text, in one place so it can be handed to a
// localisation library later. FAKED (SPK-0005 plan): English only,
// no localisation library.
export const messages = {
  title: "Brew calculator",
  methodLabel: "Brewing method",
  methods: {
    pourOver: "Pour-over",
    frenchPress: "French press",
    espresso: "Espresso",
  } satisfies Record<Method, string>,
  amountLabel: {
    filter: "How much do you want to drink? (ml)",
    shots: "How many shots? (1–4)",
  },
  coffee: (g: number) => `Coffee: ${g} g`,
  coffeeHint: "Weigh the ground coffee.",
  water: (g: number) => `Water to pour: ${g} g (${g} ml)`,
  waterHint: "The grounds keep some water, so you pour a little more than you drink.",
  yield: (g: number) => `In the cup: ${g} g of espresso`,
  yieldHint: "Stop the shot when the cup weighs this much.",
  refusals: {
    empty: () => "Type an amount.",
    notANumber: () => "Type a number, digits only.",
    notWhole: () => "Type a whole number, without decimals.",
    tooSmall: (min: number, unit: string) => `Type at least ${min} ${unit}.`,
    tooLarge: (max: number, unit: string) => `Type at most ${max} ${unit}.`,
  } satisfies Record<RefusalReason, (limit: number, unit: string) => string>,
  units: {
    filter: (_n: number) => "ml",
    shots: (n: number) => (n === 1 ? "shot" : "shots"),
  },
  assumedNote:
    "Prototype: the ratios (1:16 pour-over, 1:14 French press, 18 g → 36 g per espresso shot) " +
    "are assumed starting points, not advice.",
};

const DEFAULT_AMOUNT: Record<Method, string> = {
  pourOver: "250",
  frenchPress: "500",
  espresso: "2",
};

export function BrewCalculator() {
  const [method, setMethod] = useState<Method>("pourOver");
  const [amount, setAmount] = useState<string>(DEFAULT_AMOUNT.pourOver);
  const inputId = useId();
  const methodName = useId();

  const kind = RECIPES[method].kind;
  const result = calculate(method, amount);

  return (
    <section aria-labelledby={`${inputId}-title`} style={{ maxWidth: "28rem", fontFamily: "sans-serif" }}>
      <h2 id={`${inputId}-title`}>{messages.title}</h2>

      <fieldset>
        <legend>{messages.methodLabel}</legend>
        {METHODS.map((m) => (
          <label key={m} style={{ marginRight: "1rem" }}>
            <input
              type="radio"
              name={methodName}
              value={m}
              checked={method === m}
              onChange={() => {
                setMethod(m);
                setAmount(DEFAULT_AMOUNT[m]);
              }}
            />{" "}
            {messages.methods[m]}
          </label>
        ))}
      </fieldset>

      <p>
        <label htmlFor={inputId}>{messages.amountLabel[kind]}</label>
        <br />
        <input
          id={inputId}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={amount}
          aria-invalid={!result.ok}
          aria-describedby={`${inputId}-result`}
          onChange={(e) => setAmount(e.target.value)}
        />
      </p>

      <div id={`${inputId}-result`} role="status" aria-live="polite" data-testid="brew-result">
        {result.ok ? (
          <ul>
            <li>
              <strong>{messages.coffee(result.coffeeG)}</strong> — {messages.coffeeHint}
            </li>
            {"waterG" in result ? (
              <li>
                <strong>{messages.water(result.waterG)}</strong> — {messages.waterHint}
              </li>
            ) : (
              <li>
                <strong>{messages.yield(result.yieldG)}</strong> — {messages.yieldHint}
              </li>
            )}
          </ul>
        ) : (
          <p data-testid="brew-refusal">
            {result.reason === "tooLarge"
              ? messages.refusals.tooLarge(result.max, messages.units[kind](result.max))
              : messages.refusals[result.reason](result.min, messages.units[kind](result.min))}
          </p>
        )}
      </div>

      <p style={{ fontSize: "0.8rem", color: "#555" }}>{messages.assumedNote}</p>
    </section>
  );
}
