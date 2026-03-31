(function(htmlFilename) {

  function toCSV(rows) {
    const esc = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
    return rows.map(r => r.map(esc).join(",")).join("\n");
  }

  function getHeaderByEntry(entryName) {
    return [...document.querySelectorAll("h4")]
      .find(h => h.textContent.includes(`Entry: ${entryName}`));
  }

  function parseHeader(entryName) {
    const h4 = getHeaderByEntry(entryName);
    if (!h4) return { gene: "", entry: entryName, uniprot: "", secreted: "No" };

    const txt = h4.textContent;
    const gene = (txt.match(/Gene:\s*([^|]+)/) || [,""])[1].trim();
    const entry = (txt.match(/Entry:\s*([^|]+)/) || [,""])[1].trim();
    const uniprot = (txt.match(/\|\s*([A-Z0-9]{6,10})\s*\|/) || [,""])[1].trim();

    let secreted="No";
    let el=h4.nextElementSibling;
    while (el && el.tagName!=="H4") {
      if (el.textContent.includes("Subcellular location:") &&
          el.textContent.toLowerCase().includes("secreted")) {
        secreted="Yes";
        break;
      }
      el=el.nextElementSibling;
    }

    return { gene, entry, uniprot, secreted };
  }

  function getSignalPeptide(entryName) {
    const container = [...document.querySelectorAll(".predicted-line")]
      .find(c => c.dataset.entry===entryName);

    if (!container) return {hasSP:"No", spEnd:""};

    const spans=[...container.querySelectorAll(".pred-aa")];
    if (!spans.length) return {hasSP:"No", spEnd:""};

    const isExtracellular = span =>
      parseFloat(getComputedStyle(span).fontSize)>=17;

    const idx = spans.findIndex(isExtracellular);

    if (idx<=0) return {hasSP:"No", spEnd:""};

    return {hasSP:"Yes", spEnd:idx};
  }

  function chimeraXLink(uniprot,start,end) {
    if (!uniprot || !start || !end) return "";
    const cmd=`open alphafold:${uniprot}; select :${start}-${end}; color red sel`;
    return `chimerax://${encodeURIComponent(cmd)}`;
  }

  function isColored(span) {
    const c=getComputedStyle(span).color.toLowerCase();
    return !(c==="rgb(0, 0, 0)" || c==="black");
  }

  // TM is indicated by italic styling on the predicted-line spans (your HTML does this for transmembrane)
  function isItalic(span) {
    const fs=(getComputedStyle(span).fontStyle||"").toLowerCase();
    return fs.includes("italic")||fs.includes("oblique");
  }

  function getDisulfideKey(span){
    const style=getComputedStyle(span);
    const bg=style.backgroundColor;
    const deco=style.textDecorationLine;
    const decoColor=style.textDecorationColor;

    const hasBG=bg && bg!=="rgba(0, 0, 0, 0)";
    const hasUnderline=deco && deco.includes("underline");

    if(!hasBG && !hasUnderline) return null;

    return `${bg}|${decoColor}`;
  }

  let pills=[...document.querySelectorAll(".selection-output > div")];
  if (!pills.length) {
    pills = [...document.querySelectorAll(".peptide-wrapper + * > div")].filter(
      d => d.textContent.includes("Selected:") && /h.+x\d+x\d+/.test(d.textContent)
    );
  }
  if (!pills.length) return { csv: "", filename: "", rowCount: 0 };

  const rows=[[
    "Gene","Entry","UniProt_ID","Is_Secreted",
    "Candidate_Peptide","Peptide","Start","End",
    "Has_Signal_Peptide","Signal_Peptide_End",
    "NFlank","CFlank","KnownOverlap",
    "DeepestInsertion1","DeepestInsertion2",
    "DeepestInsertionContained1","DeepestInsertionContained2",
    "ExtraC_Max","ExtraC_Mean",
    "Extra_Max","Extra_Mean",
    "Global_Max","Global_Mean",
    "GlobalC_Max","GlobalC_Mean",
    "NtermMotif","NtermFreq",
    "CtermMotif","CtermFreq",
    "Hotspot1_Start","Hotspot1_End","Hotspot1_HasCys",
    "Hotspot2_Start","Hotspot2_End","Hotspot2_HasCys",
    "Hotspot3_Start","Hotspot3_End","Hotspot3_HasCys",
    "TM1_Start","TM1_End",
    "TM2_Start","TM2_End",
    "Disulfide1_Start","Disulfide1_End",
    "Disulfide2_Start","Disulfide2_End",
    "Disulfide3_Start","Disulfide3_End",
    "Extracellular_First15_Mean",
    "Extracellular_Last15_Mean",
    "Avg_Pathogenicity","Max_Pathogenicity",
    "Avg_RelASA","Max_RelASA",
    "Avg_BlosMam","Max_BlosMam",
    "Avg_BlosAll","Max_BlosAll",
    "ChimeraX_Link"
  ]];

  pills.forEach(pill => {

    const text=pill.textContent.replace("✖","").trim();
    const peptide=text.match(/Selected:\s*([A-Za-z]+)/)?.[1]||"";
    const m=text.match(/h(.+?)x(\d+)x(\d+)/);
    if (!m) return;

    const entryName=m[1];
    const start=parseInt(m[2],10);
    const end=parseInt(m[3],10);

    const {gene,entry,uniprot,secreted}=parseHeader(entryName);
    const {hasSP,spEnd}=getSignalPeptide(entryName);

    const predContainer=[...document.querySelectorAll(".predicted-line")]
      .find(c=>c.dataset.entry===entryName);
    if (!predContainer) return;

    const spans=[...predContainer.querySelectorAll(".pred-aa")];

    const region=spans.filter(s=>{
      const i=parseInt(s.dataset.index,10)+1;
      return i>=start && i<=end;
    });

    /* ===== REAL ROW SCAN ===== */

    const realContainer=[...document.querySelectorAll(".actual-line")]
      .find(c=>c.dataset.entry===entryName);

    let knownOverlap="no";
    let deepest=["",""];
    let deepestContained=["no","no"];

    if (realContainer){

      const realSpans=[...realContainer.querySelectorAll("span")];

      let greenPositions=[];
      let redPositions=[];

      realSpans.forEach((span,i)=>{
        const pos=i+1;
        const color=getComputedStyle(span).color.toLowerCase();

        if(color.includes("red") || color.includes("255, 0, 0"))
          redPositions.push(pos);

        if(color.includes("green") || color.includes("0, 128, 0"))
          greenPositions.push(pos);
      });

      if(redPositions.length){
        const overlap=redPositions.filter(p=>p>=start && p<=end);
        if(overlap.length){
          const min=Math.min(...overlap);
          const max=Math.max(...overlap);
          knownOverlap=(min===start && max===end)
            ? "identical"
            : `${min}-${max}`;
        }
      }

      greenPositions.slice(0,2).forEach((pos,i)=>{
        deepest[i]=pos;
        if(pos>=start && pos<=end)
          deepestContained[i]="yes";
      });
    }

    /* HOTSPOTS */

    const runs=[]; let run=null;
    region.forEach(span=>{
      const i=parseInt(span.dataset.index,10)+1;
      if (isColored(span)) {
        if (!run) run={start:i,end:i};
        else run.end=i;
      } else if (run) { runs.push(run); run=null; }
    });
    if (run) runs.push(run);

    const hotspots=runs.slice(0,3);
    const HS=hotspots.map(h=>[h?.start||"",h?.end||""]).flat();
    while(HS.length<6) HS.push("","");

    /* HOTSPOT CYSTEINE FLAGS */
    // For each hotspot, check whether any residue in [hotspot.start, hotspot.end] is 'C'
    const hotspotHasCys = hotspots.map(h => {
      if (!h || h.start === "" || h.end === "") return "";
      const hasCys = spans.some(s => {
        const pos = parseInt(s.dataset.index, 10) + 1;
        return pos >= h.start && pos <= h.end && s.dataset.aa === "C";
      });
      return hasCys ? "yes" : "no";
    });
    while(hotspotHasCys.length < 3) hotspotHasCys.push("");

    /* ===========================
       TM (GENE-WIDE after SP)
       Output MUST be:
       TM1_Start TM1_End TM2_Start TM2_End
       =========================== */

    const tmRuns=[];
    let tm=null;

    spans.forEach(span=>{
      const pos=parseInt(span.dataset.index,10)+1;

      // start scanning strictly AFTER SP end
      if (spEnd !== "" && pos <= spEnd) return;

      if (isItalic(span)) {
        if (!tm) tm={start:pos,end:pos};
        else tm.end=pos;
      } else if (tm) {
        tmRuns.push(tm);
        tm=null;
      }
    });
    if (tm) tmRuns.push(tm);

    // Fill the 4 TM columns explicitly in correct order
    const TM1_Start = tmRuns[0] ? tmRuns[0].start : "";
    const TM1_End   = tmRuns[0] ? tmRuns[0].end   : "";
    const TM2_Start = tmRuns[1] ? tmRuns[1].start : "";
    const TM2_End   = tmRuns[1] ? tmRuns[1].end   : "";

    /* DISULFIDE */

    const disulfideContainer=[...document.querySelectorAll(".disulfide-line")]
      .find(c=>c.dataset.entry===entryName);

    const DS=["","","","","",""];

    if(disulfideContainer){

      const dsSpans=[...disulfideContainer.querySelectorAll("span")];
      const groups={};

      dsSpans.forEach((span,i)=>{
        const pos=i+1;
        if(pos<start||pos>end) return;
        if(span.textContent!=="C") return;

        const key=getDisulfideKey(span);
        if(!key) return;

        groups[key] ||= [];
        groups[key].push(pos);
      });

      const pairs=Object.values(groups)
        .map(arr=>arr.slice(0,2))
        .filter(arr=>arr.length===2)
        .slice(0,3);

      const flat=pairs.flat();
      for(let i=0;i<flat.length;i++) DS[i]=flat[i];
    }

    /* N/C FLANK */

    const NFlank=spans.filter(s=>{
      const i=parseInt(s.dataset.index,10)+1;
      return i>=Math.max(1,start-10)&&i<start;
    }).map(s=>s.dataset.aa).join("");

    const CFlank=spans.filter(s=>{
      const i=parseInt(s.dataset.index,10)+1;
      return i>end&&i<=end+10;
    }).map(s=>s.dataset.aa).join("");

    /* stats */

    const extraC=[],extra=[],global=[],globalC=[];
    region.forEach(span=>{
      const eC=parseFloat(span.dataset.extracellularC);
      const e=parseFloat(span.dataset.extracellularAll);
      const g=parseFloat(span.dataset.globalAll);
      const gC=parseFloat(span.dataset.globalC);
      if(!isNaN(eC)) extraC.push(eC);
      if(!isNaN(e)) extra.push(e);
      if(!isNaN(g)) global.push(g);
      if(!isNaN(gC)) globalC.push(gC);
    });

    const stat=arr=>({
      max:arr.length?Math.max(...arr).toFixed(4):"",
      mean:arr.length?(arr.reduce((a,b)=>a+b,0)/arr.length).toFixed(4):""
    });

    const sExtraC=stat(extraC);
    const sExtra=stat(extra);
    const sGlobal=stat(global);
    const sGlobalC=stat(globalC);

    const nAuto=text.match(/([A-Z]+)-N\s+([\d.]+%|N\/A)/);
    const cAuto=text.match(/([A-Z]+)-C\s+([\d.]+%|N\/A)/);

    /* ===========================
     COLOR → SCORE INVERSION
     pathogenicity_to_color: blue(0)→white(0.5)→red(1.0)
     0.0 → rgb(8,48,107)  0.5 → rgb(255,255,255)  1.0 → rgb(103,0,13)
     Discriminant: R≤G means first half (blue→white), R>G means second half (white→red)
     =========================== */

  function colorToScore(r,g,b){
    if(r<=g){
      // blue→white: use R channel [8..255]
      return Math.max(0,Math.min(1,(r-8)/247))*0.5;
    } else {
      // white→red: use G channel [255..0]
      return 0.5+Math.max(0,Math.min(1,(255-g)/255))*0.5;
    }
  }

  function lineScoreStats(entryName,lineClass,start,end){
    const container=[...document.querySelectorAll('.'+lineClass)]
      .find(c=>c.dataset.entry===entryName);
    if(!container) return {mean:'',max:''};
    const spans=[...container.querySelectorAll('span')];
    const vals=[];
    for(let i=start-1;i<=end-1;i++){
      if(i<0||i>=spans.length) continue;
      const bg=getComputedStyle(spans[i]).backgroundColor;
      const m=bg.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
      if(!m) continue;
      vals.push(colorToScore(parseInt(m[1]),parseInt(m[2]),parseInt(m[3])));
    }
    if(!vals.length) return {mean:'',max:''};
    return {
      mean:(vals.reduce((a,b)=>a+b,0)/vals.length).toFixed(4),
      max:Math.max(...vals).toFixed(4)
    };
  }

  function extracMean(begin,fin){
      const vals=[];
      region.forEach(span=>{
        const pos=parseInt(span.dataset.index,10)+1;
        if(pos>=begin&&pos<=fin){
          const ec=parseFloat(span.dataset.extracellularC);
          const ea=parseFloat(span.dataset.extracellularAll);
          if(!isNaN(ec)&&!isNaN(ea)) vals.push((ec+ea)/2);
        }
      });
      if(!vals.length) return "";
      return (vals.reduce((a,b)=>a+b,0)/vals.length).toFixed(4);
    }

    const first15=extracMean(start,Math.min(start+14,end));
    const last15=extracMean(Math.max(end-14,start),end);

    const pathStats    = lineScoreStats(entryName,'pathogenicity-line',start,end);
    const asaStats     = lineScoreStats(entryName,'relASA-line',start,end);
    const blosMamStats = lineScoreStats(entryName,'blos-mam-line',start,end);
    const blosAllStats = lineScoreStats(entryName,'blos-all-line',start,end);

    rows.push([
      gene,entry,uniprot,secreted,
      `h${entryName}x${start}x${end}`,
      peptide,start,end,
      hasSP,spEnd,
      NFlank,CFlank,knownOverlap,
      ...deepest,
      ...deepestContained,
      sExtraC.max,sExtraC.mean,
      sExtra.max,sExtra.mean,
      sGlobal.max,sGlobal.mean,
      sGlobalC.max,sGlobalC.mean,
      nAuto?.[1]||"",nAuto?.[2]||"",
      cAuto?.[1]||"",cAuto?.[2]||"",
      HS[0],HS[1],hotspotHasCys[0],
      HS[2],HS[3],hotspotHasCys[1],
      HS[4],HS[5],hotspotHasCys[2],
      TM1_Start, TM1_End,
      TM2_Start, TM2_End,
      ...DS,
      first15,last15,
      pathStats.mean,pathStats.max,
      asaStats.mean,asaStats.max,
      blosMamStats.mean,blosMamStats.max,
      blosAllStats.mean,blosAllStats.max,
      chimeraXLink(uniprot,start,end)
    ]);

  });

  const meta=document.getElementById("original-filename");
  const htmlName=meta?.content||htmlFilename||"HTML";
  const baseName = htmlName.replace(/\.html$/i, "");
  return {
    csv: toCSV(rows),
    filename: `Export_${baseName}_dg.csv`,
    rowCount: rows.length - 1
  };

})