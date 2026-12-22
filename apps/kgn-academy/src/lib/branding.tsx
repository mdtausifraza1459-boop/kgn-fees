import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

export const DEFAULT_LOGO =
  'https://images.fillout.com/orgid-902922/flowpublicid-default/widgetid-default/2A2ihL59c3hkWLkP5MSRbZ/pasted-image-1792750647040-2c6l96cy.jpg';

interface BrandingState {
  logoUrl: string;
  refreshLogo: () => Promise<void>;
  setLogoUrl: (url: string) => void;
}

const BrandingContext = createContext<BrandingState>({
  logoUrl: DEFAULT_LOGO,
  refreshLogo: async () => {},
  setLogoUrl: () => {},
});

export function BrandingProvider({ children }: { children: ReactNode }) {
  const [logoUrl, setLogoUrl] = useState(DEFAULT_LOGO);

  const refreshLogo = useCallback(async () => {
    try {
      const res = await fetch('/api/media/public', { credentials: 'include' });
      if (!res.ok) return;
      const data = (await res.json()) as { logoUrl?: string };
      if (data?.logoUrl && /^https:\/\//i.test(data.logoUrl)) {
        setLogoUrl(data.logoUrl);
      } else {
        setLogoUrl(DEFAULT_LOGO);
      }
    } catch {
      // keep default logo fallback
    }
  }, []);

  useEffect(() => {
    void refreshLogo();
  }, [refreshLogo]);

  return (
    <BrandingContext.Provider value={{ logoUrl, refreshLogo, setLogoUrl }}>
      {children}
    </BrandingContext.Provider>
  );
}

export function useBranding() {
  return useContext(BrandingContext);
}
