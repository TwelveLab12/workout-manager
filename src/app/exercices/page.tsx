import type { Metadata } from "next";
import { ExercisesScreen } from "@/features/exercises/exercises-screen";

export const metadata: Metadata = { title: "Exercices" };

export default function ExercisesPage() {
  return <ExercisesScreen />;
}
