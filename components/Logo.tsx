import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * The WOWS mark, in whichever polarity the current theme needs.
 *
 * Both variants render and CSS picks one, rather than reading the theme with
 * `useTheme()` and rendering a single `<Image>`. next-themes only knows the
 * resolved theme on the client, so the hook approach makes every consumer a
 * client component and still paints the wrong mark for one frame on first
 * load — a black logo flashing on a dark header. The `.dark` class is on
 * `<html>` before first paint, so `dark:` variants are correct from the very
 * first frame and this stays a server component.
 *
 * The second file costs almost nothing: `next/image` serves each at the size
 * it is actually displayed, so a 40px-tall header logo transfers around a
 * kilobyte per variant rather than the 512px source.
 *
 * Sized by HEIGHT (`h-8 w-auto`), not into a square box. The mark is 1.67:1,
 * so a square container would letterbox it and render it at ~60% of the height
 * it was given — which is what makes a wide logo look accidentally small.
 */
export default function Logo({
  className,
  priority = false,
}: {
  className?: string;
  priority?: boolean;
}) {
  const common = cn("w-auto object-contain", className);

  return (
    <>
      <Image
        src="/assets/icons/wows-mark-light.png"
        alt=""
        width={512}
        height={307}
        priority={priority}
        className={cn(common, "dark:hidden")}
      />
      <Image
        src="/assets/icons/wows-mark-dark.png"
        alt=""
        width={512}
        height={306}
        priority={priority}
        className={cn(common, "hidden dark:block")}
      />
    </>
  );
}
