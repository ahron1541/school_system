export default function ScanLegend({ publicDisplay = false, compact = false }) {
  const items = [
    ['green', 'Green', 'Scan accepted'],
    ['yellow', 'Yellow', 'Entry permitted - ID not validated'],
    ['orange', 'Orange', 'Entry permitted - please see the Guard'],
    ['red', 'Red', 'Entry denied or ID not registered'],
  ];
  return <section className="scan-legend" aria-label="Scan light meanings">
    <h2>Scan lights</h2>
    <ul>{items.map(([color, name, meaning]) => <li key={color}>
      <span className={`reader-light reader-light-${color}`} aria-hidden="true" />
      <span>{compact?({green:'Accepted',yellow:'ID not validated',orange:'See the Guard',red:'Denied / not registered'})[color]:<><strong>{name}</strong> - {meaning}</>}</span>
    </li>)}</ul>
  </section>;
}
