// Each poster is a small teaching diagram, never a simulated video frame.
function Diagram({ art }) {
  switch (art) {
    case 'circuit':
      return <>
        <path d="M43 90H85V55H135l5 -9 10 18 10 -18 10 18 10 -18 10 18 5 -9H245V125H195l-5 9 -10 -18 -10 18 -10 -18 -10 18 -10 -18 -5 9H85V90M245 90H287"/>
        {[43,85,245,287].map(x => <circle key={x} cx={x} cy="90" r="4" fill="currentColor"/>)}
        <text x="165" y="35">6 Ω</text><text x="165" y="155">3 Ω</text>
      </>;
    case 'court':
      return <>
        <circle cx="165" cy="78" r="61" fill="currentColor" opacity=".14"/>
        <path d="M63 137H267M72 130H258M82 122H248M82 69H248L165 29Z M88 76H242M165 40L110 62H220Z"/>
        {[93,120,147,174,201,228].map(x => <path key={x} d={`M${x} 81h9v36h-9z`}/>)}
      </>;
    case 'curve':
      return <>
        <path opacity=".5" d="M48 24V143H286M48 60H286M111 33V143" strokeDasharray="4 5"/>
        <path d="M48 143C71 143 82 33 111 33S148 76 171 76 201 54 222 54 241 61 281 61" strokeWidth="3.5"/>
        <circle cx="111" cy="33" r="4" fill="currentColor"/>
        <text x="215" y="111">y(t)</text>
      </>;
    case 'house':
      return <>
        {[45,65,85,105].map(r => <path key={r} strokeWidth="11" strokeDasharray="1 15"
          d={`M${165-r} 133a${r} ${r} 0 0 1 ${2*r} 0`}/>)}
        <path d="M141 133h48v-12h-48z"/>
      </>;
    case 'ports':
      return <>
        <path d="M110 42H220V136H110ZM48 61H110M48 117H110M220 61H282M220 117H282M75 55l7 6 -7 6M255 55l-7 6 7 6"/>
        <text x="165" y="99" fontSize="34">[ Z ]</text>
        <text x="77" y="95">V₁</text><text x="253" y="95">V₂</text>
      </>;
    case 'book':
      return <>
        <path d="M165 52Q123 24 71 42V129Q123 111 165 139Q207 111 259 129V42Q207 24 165 52V139M62 54V141Q113 125 165 147Q217 125 268 141V54"/>
        {[58,70,82,94,106].map(y => <path key={y} d={`M88 ${y}q29 -6 60 7m34 0q31 -13 60 -7`}/>)}
      </>;
  }
}

export function BriefingArt({ item }) {
  return (
    <div className="briefing-art" style={{ '--ink': item.color }} aria-hidden="true">
      <svg viewBox="0 0 330 180" fill="none" stroke="currentColor" strokeWidth="2.3"
        strokeLinecap="round" strokeLinejoin="round" textAnchor="middle">
        <Diagram art={item.art} />
      </svg>
      <span>{item.duration}</span>
    </div>
  );
}
