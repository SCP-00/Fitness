const paths: Record<string, string> = {
  food: "M3 11h18c0 5-4 9-9 9s-9-4-9-9Zm5 10h8M12 11C11 5 16 3 20 3c0 4-2 7-8 8Zm-1 0C10 6 7 5 4 5c0 3 2 5 7 6Z",
  calendar: "M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm2-3v6m10-6v6M3 11h18m-13 5h2m4 0h2",
  medal: "M8 3h8v6a4 4 0 0 1-8 0V3Zm0 2H3v2a5 5 0 0 0 6 5m7-7h5v2a5 5 0 0 1-6 5m-3 1v5m-5 3h10l-2-3H9Z",
  sun: "M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1",
  moon: "M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z",
  home: "M3 10 12 3l9 7v10h-7v-7h-4v7H3Z",
  bolt: "M14 2 4 14h7l-1 8 10-13h-7Z",
  tape: "M3 15V8a9 5 0 1 1 18 0v8a9 5 0 0 1-18 0Zm0-7a9 5 0 0 0 18 0M9 13v4m6-4v3",
  history: "M3 5v6h6M3 11a9 9 0 1 1 2 7m7-11v5l3 2",
  gear: "M6 5v14M3 8v8M18 5v14M21 8v8M6 12h12",
  tune: "M3 6h6m4 0h8M3 18h10m4 0h4M9 4h4v4H9ZM13 16h4v4h-4Z",
  plus: "M12 5v14M5 12h14",
  go: "M5 12h14m-6-6 6 6-6 6",
  down: "m7 10 5 5 5-5",
  graph: "M4 20v-6m7 6V4m8 16V9",
  x: "M6 6l12 12M6 18 18 6",
  time: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2",
  heart: "M12 20 4 12C-2 5 7 0 12 7 17 0 26 5 20 12Z",
  check: "m4 12 5 5 11-11",
  run: "M5 20l5-5-3-3 4-6 5 4h5m-9 3 4 2 2 6M4 9l3-4h4M17 3a1 1 0 1 1-2 0 1 1 0 0 1 2 0",
};
export const icon = (name: string) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
export function art() {
  const plates = (x: number, y: number) =>
    [0, 1, 2]
      .map(
        (
          n,
        ) => `<g transform="translate(${x + n * 19} ${y}) scale(${[0.82, 1, 0.88][n]})">
 <rect x="-20" y="-77" width="23" height="154" fill="url(#edge)"/>
 <ellipse rx="47" ry="77" cx="-18" fill="url(#edge)" stroke="#cbc5ff" stroke-width="1"/>
 <ellipse rx="47" ry="77" cx="3" fill="url(#face)" stroke="#eeedff" stroke-width="2"/>
 <ellipse rx="37" ry="62" cx="4" fill="none" stroke="#282239" stroke-width="7"/>
 <ellipse rx="36" ry="61" cx="5" fill="none" stroke="#b9b3fa" stroke-width="1.5"/>
 <ellipse rx="23" ry="38" cx="5" fill="#272637" stroke="#8c89bb" stroke-width="2"/>
 <ellipse rx="13" ry="21" cx="7" fill="url(#steel)"/>
 </g>`,
      )
      .join("");
  return `<svg class="art" aria-hidden="true" viewBox="0 0 410 260">
 <defs>${[
   ["edge", "#faf7ff", "#605b91", "#161428", "#78739c", "#171622"],
   ["face", "#998ddc", "#51487b", "#332e51", "#171726", "#787099"],
   ["steel", "#151625", "#efefff", "#8f8baa", "#292638", "#68627d"],
 ]
   .map(
     ([id, ...c]) =>
       `<linearGradient id="${id}" x1="0" x2="0" y1="0" y2="1">${c.map((v, i) => `<stop offset="${i / 4}" stop-color="${v}"/>`).join("")}</linearGradient>`,
   )
   .join("")}</defs>
 ${Array.from({ length: 9 }, (_, i) => `<ellipse cx="223" cy="130" rx="${100 + i * 18}" ry="${100 + i * 18}" fill="none" stroke="#eeeaff" opacity=".22"/>`).join("")}
 <g transform="rotate(-26 210 130)"><g transform="translate(99 110) skewY(8)">
 ${plates(0, 0)}
 <rect x="45" y="-15" width="162" height="31" rx="6" fill="url(#steel)"/>
 ${Array.from({ length: 25 }, (_, i) => `<path d="M${60 + i * 4} -13l-6 26" stroke="#242333" opacity=".45"/>`).join("")}
 ${plates(183, 0)}<rect x="227" y="-12" width="25" height="24" fill="url(#steel)"/><ellipse cx="252" cy="0" rx="8" ry="12" fill="#c0fa53" stroke="#e6ffb2" stroke-width="2"/>
 </g></g></svg>`;
}
