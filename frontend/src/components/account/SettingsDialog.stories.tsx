import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { StoryAuthProvider } from "../../../.storybook/StoryAuthProvider";
import SettingsDialog from "./SettingsDialog";

function Preview() {
  const [open, setOpen] = useState(true);
  return (
    <StoryAuthProvider>
      <button type="button" onClick={() => setOpen(true)}>Open Settings preview</button>
      <SettingsDialog isOpen={open} onClose={() => setOpen(false)} />
    </StoryAuthProvider>
  );
}

const meta = {
  title: "Settings/Account dialog",
  component: SettingsDialog,
  args: { isOpen: true, onClose: () => undefined },
  parameters: { layout: "fullscreen" },
  tags: ["autodocs"],
  render: () => <Preview />,
} satisfies Meta<typeof SettingsDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

export const English: Story = { globals: { locale: "en" } };
export const Portuguese: Story = { globals: { locale: "pt-PT" } };
