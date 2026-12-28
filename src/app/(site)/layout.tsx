import { LazyStage } from "@/components/metal/LazyStage";
import { Footer } from "@/components/site/Footer";
import { Header } from "@/components/site/Header";
import { Loader } from "@/components/site/Loader";
import { SmoothScroll } from "@/components/stage/SmoothScroll";

/** The stage, header and loader stay mounted while pages change underneath, so the metal can flow from one to the next. */
export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <Loader />
      <SmoothScroll />
      <LazyStage />
      <Header />
      <div className="relative z-[1]">{children}</div>
      <div className="relative z-[1]">
        <Footer />
      </div>
    </>
  );
}
