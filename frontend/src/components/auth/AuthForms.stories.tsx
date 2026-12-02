import type { Meta, StoryObj } from "@storybook/react";
import ChangePasswordForm from "./ChangePasswordForm";
import CompleteProfileForm from "./CompleteProfileForm";

const meta = {
  title: "Account/Setup forms",
  component: ChangePasswordForm,
  args: { onSuccess: () => undefined },
  decorators: [Story => <div className="w-full max-w-md rounded-xl border bg-white p-6"><Story /></div>],
  parameters: { layout: "padded" },
} satisfies Meta<typeof ChangePasswordForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const PasswordEnglish: Story = { globals: { locale: "en" } };
export const PasswordPortuguese: Story = { globals: { locale: "pt-PT" } };
export const RequiredPasswordPortuguese: Story = { globals: { locale: "pt-PT" }, args: { required: true } };
export const ProfileEnglish: Story = { globals: { locale: "en" }, render: () => <CompleteProfileForm onSuccess={async () => undefined} /> };
export const ProfilePortuguese: Story = { globals: { locale: "pt-PT" }, render: () => <CompleteProfileForm onSuccess={async () => undefined} /> };
