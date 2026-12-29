import { notFound } from "next/navigation";
import { MockupCalibration } from "@/features/device-mockups/mockup-calibration";

export default function CalibrationPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <MockupCalibration />;
}
