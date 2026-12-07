import { expect, type Page } from "@playwright/test";

/**
 * Drives the model editor through its accessible names. The parity specs call only this
 * driver, so a redesign changes this file while the golden payloads stay as they are.
 * The goldens were recorded on the original (pre-2026-12) design.
 */
export type EditorStepName = "Overview" | "Scale and scoring" | "Structure" | "Target profiles" | "Review";
export type ElementKind = "Dimension" | "Module" | "Practice";

export const editor = {

  async startNewModel(page: Page) {
    await page.goto("curator/maturity-models/new");
    await page.getByRole("button", { name: "Start building", exact: true }).click();
    await expect(page.getByRole("tablist", { name: "Model editor steps" })).toBeVisible();
  },

  async openStep(page: Page, step: EditorStepName) {
    await page.getByRole("tablist", { name: "Model editor steps" }).getByRole("tab", { name: new RegExp(`^${step}( \\d|$)`) }).click();
  },

  /** Opens an element by its accessible name, "Kind: name (code)"; `nth` picks among matches. */
  async select(page: Page, kind: ElementKind, name: string | RegExp, nth = 0) {
    const label = typeof name === "string" ? new RegExp(`^${kind}: ${name}`) : name;
    await page.getByRole("navigation", { name: "Model outline" }).getByRole("button", { name: label }).nth(nth).click();
  },

  async addDimension(page: Page) {
    await page.getByRole("button", { name: "Add dimension", exact: true }).first().click();
  },

  async elementTab(page: Page, tab: string) {
    await page.getByRole("tablist", { name: /^(Dimension|Module|Practice) settings$/ }).getByRole("tab", { name: new RegExp(`^${tab}`) }).click();
  },

  async openQuestion(page: Page, number: number) {
    await page.getByRole("button", { name: new RegExp(`^Edit question ${number}:`) }).click();
    return page.getByRole("dialog");
  },

  async closeQuestion(page: Page) {
    await page.getByRole("dialog").getByRole("button", { name: "Close question editor" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  },

  /** Opens every step, element, element tab, question and question tab without editing. */
  async visitEverything(page: Page) {
    for (const step of ["Overview", "Scale and scoring", "Target profiles", "Structure"] as const) await this.openStep(page, step);
    const expandAll = page.getByRole("button", { name: "Expand all", exact: true });
    if (await expandAll.isEnabled()) await expandAll.click();
    const nodes = page.getByRole("navigation", { name: "Model outline" }).getByRole("button", { name: /^(Dimension|Module|Practice): / });
    const count = await nodes.count();
    expect(count).toBeGreaterThan(10);
    for (let index = 0; index < count; index++) {
      await nodes.nth(index).click();
      const settings = page.getByRole("tablist", { name: /^(Dimension|Module|Practice) settings$/ });
      const tabs = settings.getByRole("tab");
      const tabCount = await tabs.count();
      for (let tab = 0; tab < tabCount; tab++) {
        await tabs.nth(tab).click();
        const questions = page.getByRole("button", { name: /^Edit question \d+:/ });
        const questionCount = await questions.count();
        for (let question = 0; question < questionCount; question++) {
          await questions.nth(question).click();
          const dialog = page.getByRole("dialog");
          const questionTabs = dialog.getByRole("tablist", { name: "Question settings" }).getByRole("tab");
          for (let item = 0; item < await questionTabs.count(); item++) await questionTabs.nth(item).click();
          await dialog.getByRole("button", { name: "Close question editor" }).click();
          await expect(dialog).toHaveCount(0);
        }
      }
    }
  },

  async save(page: Page, editing: boolean) {
    await this.openStep(page, "Review");
    await page.getByRole("button", { name: editing ? "Create inactive version" : "Create inactive model", exact: true }).click();
  },
};
