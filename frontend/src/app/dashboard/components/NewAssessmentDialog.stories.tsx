import type { Meta, StoryObj } from "@storybook/react";
import type { MaturityModelSummary } from "@/api/types";
import NewAssessmentDialog from "./NewAssessmentDialog";

const meta = {
  title: "Assessment/Organization creation",
  component: NewAssessmentDialog,
  parameters: { layout: "fullscreen", nextjs: { appDirectory: true } },
  args: { open: true, onClose: () => {}, administrator: true, organizationName: "Example organization",
    models: [{ id: 3, name: "Capability model", version: 2, isActive: true, moduleCount: 3, totalQuestions: 12, dimensionCount: 2 } as MaturityModelSummary] },
} satisfies Meta<typeof NewAssessmentDialog>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Administrator: Story = {};
export const Member: Story = { args: { administrator: false } };
export const NoActiveModels: Story = { args: { models: [] } };
