import { type Animation, type Pose, buildSkeleton, extentX, VIEW } from "@/lib/workout/figure";
import { type Character, drawFigure, type Prim } from "@/lib/workout/render";

/** One frame of an exercise figure as SVG (pure: works in server and client components). */
export function FigureSvg({
  anim,
  pose,
  centre,
  extent,
  className,
  title,
  character = "female",
}: {
  anim: Animation;
  pose: Pose;
  /** World x shown in the middle; defaults to the centre of the whole animation. */
  centre?: number;
  extent?: [number, number];
  className?: string;
  /** Accessible name; omit for decorative use. */
  title?: string;
  /** Which demo athlete to draw. */
  character?: Character;
}) {
  const ext = extent ?? extentX(anim);
  const cx = centre ?? (ext[0] + ext[1]) / 2;
  const prims = drawFigure(buildSkeleton(pose, anim.view), anim, cx, ext, character);
  return (
    <svg viewBox={`0 0 ${VIEW.w} ${VIEW.h}`} className={className} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      {prims.map((p, i) => (
        <Shape key={i} p={p} />
      ))}
    </svg>
  );
}

function Shape({ p }: { p: Prim }) {
  switch (p.k) {
    case "line":
      return <line x1={p.d[0][0]} y1={p.d[0][1]} x2={p.d[1][0]} y2={p.d[1][1]} stroke={p.c} strokeWidth={p.w} strokeLinecap="round" />;
    case "poly":
      return <polyline points={p.pts.map((q) => q.join(",")).join(" ")} fill="none" stroke={p.c} strokeWidth={p.w} strokeLinecap="round" strokeLinejoin="round" />;
    case "path":
      return <path d={p.d} fill="none" stroke={p.c} strokeWidth={p.w} strokeLinecap="round" />;
    case "fill":
      return <path d={p.d} fill={p.fill} stroke={p.fill} strokeWidth={0.4} strokeLinejoin="round" />;
    case "circle":
      return <circle cx={p.at[0]} cy={p.at[1]} r={p.r} fill={p.fill} />;
    case "ellipse":
      return <ellipse cx={p.at[0]} cy={p.at[1]} rx={p.rx} ry={p.ry} fill={p.fill} />;
    case "rect":
      return <rect x={p.x} y={p.y} width={p.w} height={p.h} rx={p.rx ?? 0} fill={p.fill} stroke={p.stroke} strokeWidth={p.stroke ? 1 : undefined} />;
  }
}

/** The most telling keyframe (the working position) for a still thumbnail. */
export function keyPose(anim: Animation): Pose {
  return anim.frames[Math.min(1, anim.frames.length - 1)].pose;
}
