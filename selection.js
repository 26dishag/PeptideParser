
(() => {

  const DIBASIC = new Set(["KK","KR","RK","RR"]);
  
  const highlightColors = [
  "#ffd1dc","#c1f0f6","#b0e57c","#ffeb99","#f7c6c7",
  "#d7bde2","#f9e79f","#aed6f1","#f5cba7","#d5f5e3"
  ];
  
  function isColored(span) {
    if (!span) return false;
    const c = getComputedStyle(span).color.toLowerCase();
    return !(c === "rgb(0, 0, 0)" || c === "black");
  }
  
  function isExtracellular(span) {
    if (!span) return false;
    return parseFloat(getComputedStyle(span).fontSize) >= 17;
  }
  
  function fmtPercent(x) {
    if (x === "N/A" || x == null || isNaN(x)) return "N/A";
    return (parseFloat(x) * 100).toFixed(2) + "%";
  }
  
  const motifLookup = window.motifLookup || {};
  const getN = m => (m && motifLookup[m]) ? motifLookup[m].NtermXFreq : "N/A";
  const getC = m => (m && motifLookup[m]) ? motifLookup[m].CtermXFreq : "N/A";
  
  document.querySelectorAll(".predicted-line").forEach(container => {
  
    const entry = container.dataset.entry;
    const wrapper = container.closest(".peptide-wrapper");
  
    const actualLine = wrapper.querySelector(".actual-line");
  
    // ===== DETECT SIGNAL PEPTIDE END =====
    let signalEnd = -1;
  
    if (actualLine) {
      const actualSpans = [...actualLine.querySelectorAll("span")];
      actualSpans.forEach((span, i) => {
        if (getComputedStyle(span).fontStyle === "italic") {
          signalEnd = i;   // keep updating → last italic wins
        }
      });
    }
  
    const nonExtraContainer =
      wrapper.querySelector(`.nonextrapred-line[data-entry='${entry}']`);
  
    const spansPred = [...container.querySelectorAll(".pred-aa")];
    if (!spansPred.length) return;
  
    const spansNonExtra = nonExtraContainer
      ? [...nonExtraContainer.querySelectorAll("span")]
      : [];
  
    const nonExtraMap = {};
    spansNonExtra.forEach((span, i) => {
      nonExtraMap[i] = span;
    });
  
    container._savedSelections ||= [];
    let colorIdx = 0;
  
    // --- Find dibasic sites AFTER signal peptide ---
    const dibasicSites = [];
  
    for (let i = signalEnd + 1; i < spansPred.length - 1; i++) {
      const pair =
        spansPred[i].dataset.aa + spansPred[i+1].dataset.aa;
  
      if (DIBASIC.has(pair)) dibasicSites.push(i);
    }
  
    const boundaries = [signalEnd + 1, ...dibasicSites, spansPred.length - 1];
  
    for (let k = 0; k < boundaries.length - 1; k++) {
  
      const L = boundaries[k];
      const R = boundaries[k+1];
  
      const start = (k === 0) ? L : (L + 2);
      const end   = (k === boundaries.length - 2)
                    ? R
                    : (R - 1);
  
      if (start <= signalEnd) continue;   // HARD BLOCK
      if (start > end) continue;
  
      let coloredCount = 0;
      let hasExtracellular = false;
  
      for (let i = start; i <= end; i++) {
  
        if (isColored(spansPred[i]) ||
            isColored(nonExtraMap[i])) {
          coloredCount++;
        }
  
        if (isExtracellular(spansPred[i])) {
          hasExtracellular = true;
        }
      }
  
      if (coloredCount < 5 || !hasExtracellular) continue;
  
      const region = spansPred.slice(start, end+1);
  
      const color =
        highlightColors[colorIdx++ % highlightColors.length];
  
      region.forEach(s => s.style.backgroundColor = color);
  
      const idxs = region.map(s => parseInt(s.dataset.index,10));
      const firstIdx = Math.min(...idxs) + 1;
      const lastIdx  = Math.max(...idxs) + 1;
      const letters  = region.map(s => s.dataset.aa).join("");
  
      const selObj = {
        letters,
        indices:[firstIdx,lastIdx],
        entry,
        color
      };
  
      container._savedSelections.push(selObj);
  
      let nStart = Math.max(firstIdx-2,1);
      let nEnd   = firstIdx;
  
      const nMotif = spansPred
        .filter(s=>{
          const i=parseInt(s.dataset.index,10)+1;
          return i>=nStart && i<=nEnd;
        })
        .map(s=>s.dataset.aa)
        .join("");
  
      const nFreq = getN(nMotif);
  
      let cStart = lastIdx+1;
      let cEnd   = lastIdx+3;
  
      const cMotif = spansPred
        .filter(s=>{
          const i=parseInt(s.dataset.index,10)+1;
          return i>=cStart && i<=cEnd;
        })
        .map(s=>s.dataset.aa)
        .join("");
  
      const cFreq = getC(cMotif);
  
      const nLabel =
        nMotif ? `${nMotif}-N ${fmtPercent(nFreq)}` : "";
  
      const cLabel =
        cMotif ? `${cMotif}-C ${fmtPercent(cFreq)}` : "";
  
      const pillText = [
        `Selected: ${letters} | h${entry}x${firstIdx}x${lastIdx}`,
        nLabel,
        cLabel
      ].filter(Boolean).join(" | ");
  
      const selBox = wrapper.nextElementSibling;
      if (!selBox) continue;

      const pill = document.createElement("div");
      pill.textContent = pillText;
      pill.style.backgroundColor = color;
      pill.style.padding="2px 5px";
      pill.style.margin="2px 0";
      pill.style.border="1px solid #ccc";
      pill.style.borderRadius="4px";
  
      const del = document.createElement("span");
      del.textContent=" ✖";
      del.style.color="red";
      del.style.cursor="pointer";
  
      del.onclick = () => {
        region.forEach(s=>s.style.backgroundColor="");
        pill.remove();
        container._savedSelections =
          container._savedSelections.filter(x=>x!==selObj);
      };
  
      pill.appendChild(del);
      selBox.appendChild(pill);
  
    }
  
  });
  
  })();