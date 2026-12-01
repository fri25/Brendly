import { redirect } from "next/navigation";
import { exigerAccesSalon } from "@/lib/salon";

export default async function PageSalon({ params }: { params: Promise<{ salonId: string }> }) {
  const { salonId } = await params;
  const { salon, role } = await exigerAccesSalon(salonId);
  redirect(`/dashboard/${salon.id}/${role === "coiffeur" ? "agenda" : "services"}`);
}
