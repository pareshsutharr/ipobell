import { describe, expect, it } from "@jest/globals";

import { buildTheme, businessColors, businessLightColors, darkColors, investorDarkColors, investorLightColors, lightColors, ROLE_LOOK_TRIAL } from "@/lib/theme/tokens";

// Trial: Investor is blue; Business is light and gold (black and gold in dark mode).
describe("the look of each side", () => {
  it("the trial is on", () => {
    expect(ROLE_LOOK_TRIAL).toBe(true);
  });
  it("Investor follows the phone's light/dark setting and is blue", () => {
    expect(buildTheme("light").colors).toBe(investorLightColors);
    expect(buildTheme("dark", "investor").colors).toBe(investorDarkColors);
    expect(buildTheme("light").look).toBe("investor");
    expect(investorLightColors.primary).toBe("#1E5BD8");
  });
  it("Business is light and gold, and black and gold on a phone set to dark mode", () => {
    const light = buildTheme("light", "business");
    expect(light.colors).toBe(businessLightColors);
    expect(light.mode).toBe("light");
    expect(light.look).toBe("business");
    expect(businessLightColors.background).toBe("#FFFFFF");
    expect(light.headerDark).toBe(true); // black header: light logo and light status bar on it
    expect(businessLightColors.headerFrom).toBe("#0B0A08");
    expect(buildTheme("light", "investor").headerDark).toBe(true);
    expect(buildTheme("dark", "business").colors).toBe(businessColors);
    expect(buildTheme("dark", "business").mode).toBe("dark");
  });
  it("every look defines every colour, and numbers stay green and red", () => {
    const keys = Object.keys(lightColors).sort();
    for (const set of [darkColors, investorLightColors, investorDarkColors, businessColors, businessLightColors]) {
      expect(Object.keys(set).sort()).toEqual(keys);
      for (const v of Object.values(set)) expect(v).toMatch(/^(#[0-9A-Fa-f]{6}|rgba\(\d+,\d+,\d+,[\d.]+\))$/);
    }
    expect(investorLightColors.gain).toBe(lightColors.gain);
    expect(businessColors.gain).toBe(darkColors.gain);
    expect(businessColors.loss).toBe(darkColors.loss);
  });
});
