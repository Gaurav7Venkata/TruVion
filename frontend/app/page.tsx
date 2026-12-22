import { Hero } from '@/components/landing/hero'
import { Features, HowItWorks, SiteFooter, TechStack } from '@/components/landing/sections'

export default function HomePage() {
  return (
    <main>
      <Hero />
      <Features />
      <HowItWorks />
      <TechStack />
      <SiteFooter />
    </main>
  )
}
