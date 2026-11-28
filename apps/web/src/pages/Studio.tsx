import { useEffect } from "react";
import { StudioHeader } from "../components/Header";
import { Inspector } from "../components/Inspector";
import { Rail } from "../components/Rail";
import { SidePanel } from "../components/SidePanel";
import { Stage } from "../components/Stage";
import { Tester } from "../components/Tester";
import { WhatChanged } from "../components/WhatChanged";
import { DEMO_PROJECT } from "../lib/demo";
import { useStore } from "../lib/store";
import { demo } from "../runtime/instances";
import { studio } from "../state/studio";
import { useLearnerSync } from "../state/sync";
import { Step1UseFirst } from "../steps/Step1UseFirst";
import { Step2BeTheModel } from "../steps/Step2BeTheModel";
import { Step3BuildTool } from "../steps/Step3BuildTool";
import { Step4Response } from "../steps/Step4Response";
import { StepLater } from "../steps/StepLater";
import { Step5Palette } from "../steps/Step5Palette";
import { applySecrets } from "../state/palette";

export function Studio() {
  const tab = useStore(studio, (s) => s.tab);
  const step = useStore(studio, (s) => s.step);
  const showWhatChanged = useStore(studio, (s) => s.showWhatChanged);
  const issues = useLearnerSync();

  useEffect(() => {
    void demo().load(DEMO_PROJECT);
    void applySecrets();
  }, []);

  useEffect(() => {
    document.getElementById("main")?.focus({ preventScroll: true });
  }, [tab, step]);

  let content;
  if (tab === "test") content = <Tester />;
  else if (tab === "inspect") content = <Inspector />;
  else if (step === 1) content = <Step1UseFirst />;
  else if (step === 2) content = <Step2BeTheModel />;
  else if (step === 3) content = <Step3BuildTool issues={issues} />;
  else if (step === 4) content = <Step4Response />;
  else if (step === 5) content = <Step5Palette />;
  else content = <StepLater n={step} />;

  return (
    <div className="studio">
      <a href="#main" className="sr-only">
        Skip to content
      </a>
      <StudioHeader />
      <div className="workspace">
        <Rail />
        <main id="main" className="main" tabIndex={-1} style={{ outline: "none" }}>
          {showWhatChanged && tab === "build" ? <WhatChanged /> : null}
          {content}
        </main>
        {tab !== "inspect" ? <SidePanel issues={issues} /> : null}
      </div>
      <Stage />
    </div>
  );
}
