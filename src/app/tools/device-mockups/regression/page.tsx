import { notFound } from "next/navigation";
import { RegressionRunner } from "./regression-runner";

export default function DeviceMockupRegressionPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <RegressionRunner />;
}
