import type { Meta, StoryObj } from "@storybook/react";
import ErrorPage from "@/app/error";

const meta = {
  title: "Feedback/Localized error",
  component: ErrorPage,
  args: { error: new Error("Story example"), reset: () => undefined },
  parameters: { layout: "fullscreen" },
  tags: ["autodocs"],
} satisfies Meta<typeof ErrorPage>;

export default meta;
type Story = StoryObj<typeof meta>;
export const English: Story = { globals: { locale: "en" } };
export const Portuguese: Story = { globals: { locale: "pt-PT" } };
