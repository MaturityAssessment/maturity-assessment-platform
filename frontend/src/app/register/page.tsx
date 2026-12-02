import SettingsButton from "@/components/settings/SettingsButton";
import RegisterForm from "./RegisterForm";

const Register = () => {
  return (
    <div className="relative flex items-center justify-center min-h-screen px-4">
      <div className="absolute right-4 top-4"><SettingsButton /></div>
      <RegisterForm />
    </div>
  );
};

export default Register;
