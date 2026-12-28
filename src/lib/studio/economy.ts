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
  reuseFirst = false,
) {
  const reused = (c: Choice) =>
    c.sheets.reduce((a, x) => a + (x.slab.remnant ? x.plan.net : 0), 0);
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
        (reuseFirst ? Number(b.remnant) - Number(a.remnant) : 0) ||
        a.area * a.cost - b.area * b.cost ||
        Number(b.remnant) - Number(a.remnant) ||
        a.code!.localeCompare(b.code!),
    );
  let reuse: Choice | undefined,
    best: Choice | undefined,
    trials = 0,
    limited = false;
  const queue: { choice: Choice; todo: string[]; copies: number }[] = [
    { choice: { sheets: [], cost: 0, fresh: 0 }, todo: paths, copies: qty },
  ];
  while (queue.length) {
    const { choice, todo, copies } = queue.shift()!;
    const next: typeof queue = [];
    // Equivalent rectangular stock differs in price and ID, not in placement.
    const layouts = new Map<string, ReturnType<typeof nest>>();
    for (const slab of candidates) {
      if (choice.sheets.some((s) => s.slab.code === slab.code)) continue;
      const cost = choice.cost + slab.area * slab.cost;
      if (!reuseFirst && best && cost > best.cost + 1e-8) break;
      if (reuseFirst && choice.fresh && slab.remnant) continue;
      if (
        reuseFirst &&
        reuse &&
        best &&
        cost >= best.cost &&
        choice.fresh + Number(!slab.remnant) > reuse.fresh
      )
        continue;
      if (trials >= Math.max(120, candidates.length)) {
        limited = true;
        break;
      }
      if (++trials % 3 === 0)
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      if (slab.width! <= gap || slab.height! <= gap) continue;
      const key = slab.width + "x" + slab.height;
      const plan =
        (!slab.holes?.length ? layouts.get(key) : undefined) ??
        nest(
          todo,
          copies,
          scale,
          slab.width!,
          slab.height!,
          gap,
          rotate,
          slab.holes,
        );
      if (!slab.holes?.length) layouts.set(key, plan);
      if (!plan.placed.length || plan.net > slab.area + 0.00005) continue;
      const fresh = choice.fresh + Number(!slab.remnant);
      const sheets = [...choice.sheets, { slab, plan }];
      const result = { cost, fresh, sheets };
      if (!plan.remaining.length) {
        if (
          !reuse ||
          fresh < reuse.fresh ||
          (fresh === reuse.fresh &&
            (reused(result) > reused(reuse) + 1e-9 ||
              (Math.abs(reused(result) - reused(reuse)) < 1e-9 &&
                cost < reuse.cost)))
        )
          reuse = result;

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
        (reuseFirst
          ? a.choice.fresh - b.choice.fresh ||
            reused(b.choice) - reused(a.choice)
          : 0) ||
        a.choice.cost / (paths.length * qty - a.todo.length) -
          b.choice.cost / (paths.length * qty - b.todo.length),
    );
    queue.unshift(...next);
  }
  return {
    best: reuseFirst ? reuse : best,
    lowest: best,
    trials,
    limited,
    eligible: candidates.length,
  };
}
