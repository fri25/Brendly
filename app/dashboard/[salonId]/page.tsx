import { redirect } from "next/navigation";
import { exigerSalon } from "@/lib/salon";

export default async function PageSalon({ params }: { params: Promise<{ salonId: string }> }) {
  const { salonId } = await params;
  const { salon } = await exigerSalon(salonId);
  redirect(`/dashboard/${salon.id}/services`);
}
