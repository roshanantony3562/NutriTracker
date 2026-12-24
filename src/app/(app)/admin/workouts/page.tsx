import { PageHeader } from "@/components/ui";
import { ExerciseLibrary } from "@/components/workout/ExerciseLibrary";
import { requireAdmin } from "@/lib/auth";
import { getDemoCharacter } from "@/lib/workout/data";
import { EXERCISES } from "@/lib/workout/exercises";

export const metadata = { title: "All workouts · Admin · Vital" };

/** Every exercise in the library, for admins only. Shows no user's plans or logs. */
export default async function AdminWorkoutsPage() {
  const admin = await requireAdmin();
  const character = await getDemoCharacter(admin.id);
  return (
    <div className="space-y-6">
      <PageHeader back="/admin" title="All workouts" sub={`${EXERCISES.length} exercises in the library. Open one to see its animation and instructions.`} />
      <ExerciseLibrary character={character} />
    </div>
  );
}
