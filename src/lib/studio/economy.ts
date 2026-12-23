import { nest } from "./nesting";
import type { Stone } from "./model";
type Slab = Stone["stock"][number];
type Picked = { slab: Slab; plan: ReturnType<typeof nest> };
type Choice = { sheets: Picked[]; cost: number; fresh: number };
// Charge the available area once per physical slab. Only a measured credit can lower this.
export async function cheapest(
  stock: Slab[],
  paths: string[],
  qty: number,
  scale: number,
  mm: number,
  gap: number,
  rotate: boolean,
  remnants: boolean,
) {
  const candidates = stock
    .filter(
      (s) =>
        s.code &&
        s.width &&
        s.height &&
        s.mm === mm &&
        s.cost > 0 &&
        s.area > 0 &&
        (remnants || !s.remnant) &&
        (!s.partial || s.holes?.length) &&
        (s.holes?.length || (s.width * s.height) / 1e6 <= s.area + 0.00005),
    )
    .sort(
      (a, b) =>
        a.area * a.cost - b.area * b.cost ||
        Number(b.remnant) - Number(a.remnant) ||
        a.code!.localeCompare(b.code!),
    );
  let best: Choice | undefined,
    trials = 0,
    limited = false;
  const queue: { choice: Choice; todo: string[]; copies: number }[] = [
    { choice: { sheets: [], cost: 0, fresh: 0 }, todo: paths, copies: qty },
  ];
  while (queue.length) {
    const { choice, todo, copies } = queue.shift()!;
    const next: typeof queue = [];
    for (const slab of candidates) {
      if (choice.sheets.some((s) => s.slab.code === slab.code)) continue;
      const cost = choice.cost + slab.area * slab.cost;
      if (best && cost > best.cost + 1e-8) break;
      if (trials >= Math.max(120, candidates.length)) {
        limited = true;
        break;
      }
      if (++trials % 3 === 0)
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      if (slab.width! <= gap || slab.height! <= gap) continue;
      const plan = nest(
        todo,
        copies,
        scale,
        slab.width!,
        slab.height!,
        gap,
        rotate,
        slab.holes,
      );
      if (!plan.placed.length || plan.net > slab.area + 0.00005) continue;
      const fresh = choice.fresh + Number(!slab.remnant);
      const sheets = [...choice.sheets, { slab, plan }];
      const result = { cost, fresh, sheets };
      if (!plan.remaining.length) {
        if (
          !best ||
          cost < best.cost - 1e-8 ||
          (Math.abs(cost - best.cost) < 1e-8 &&
            (fresh < best.fresh ||
              (fresh === best.fresh && sheets.length < best.sheets.length)))
        )
          best = result;
      } else if (sheets.length < 60)
        next.push({ choice: result, todo: plan.remaining, copies: 1 });
    }
    if (limited) break;
    next.sort(
      (a, b) =>
        a.choice.cost / (paths.length * qty - a.todo.length) -
        b.choice.cost / (paths.length * qty - b.todo.length),
    );
    queue.unshift(...next);
  }
  return { best, trials, limited, eligible: candidates.length };
}
