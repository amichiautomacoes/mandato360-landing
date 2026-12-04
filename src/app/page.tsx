import { AudienceSection } from "@/components/landing/AudienceSection";
import { AnchorNavigation } from "@/components/landing/AnchorNavigation";
import { FinalCTA } from "@/components/landing/FinalCTA";
import { FloatingContact } from "@/components/landing/FloatingContact";
import { Footer } from "@/components/landing/Footer";
import { Header } from "@/components/landing/Header";
import { Hero } from "@/components/landing/Hero";
import { LightboxProvider } from "@/components/landing/LightboxProvider";
import { SolutionSection } from "@/components/landing/SolutionSection";
import { content } from "@/lib/content";

export default function HomePage() {
  return (
    <LightboxProvider labels={content.lightbox}>
      <AnchorNavigation />
      <Header brand={content.brand} navigation={content.navigation} accessibility={content.accessibility} contact={content.contact_button} />
      <main id="main-content" tabIndex={-1}>
        <Hero hero={content.hero} contact={content.contact_button} />
        <SolutionSection solution={content.solution} />
        <AudienceSection audience={content.audience} />
        <FinalCTA cta={content.cta} contact={content.contact_button} />
      </main>
      <Footer brand={content.brand} footer={content.footer} navigationLabel={content.accessibility.footer_navigation} />
      <FloatingContact contact={content.contact_button} />
    </LightboxProvider>
  );
}
