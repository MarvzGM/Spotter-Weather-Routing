// "How risk is scored" (part 10): the brief's table (from the server's own rules), the load rules, and how the
// recommended route is chosen. MUI Dialog for focus trap, Escape and the scrim.
import Dialog from '@mui/material/Dialog';
import { AlertLine, Icon } from '../../../shared/ui';
import { loadLines, tableRows, useRiskRules } from '../model/rulesTable';

export function RulesDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { rules, failed } = useRiskRules(open);
  return (
    <Dialog open={open} onClose={onClose} aria-labelledby="rules-title" slotProps={{ paper: { className: 'rules', 'data-part': 'rules-dialog' } as object }}>
      <div className="rules-head">
        <h2 id="rules-title">How risk is scored</h2>
        <button type="button" className="mapbtn" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
      </div>
      <p>Each checkpoint uses the forecast for the hour the truck gets there. Its level is the worst of wind, rain and snow; the load rules can raise it, never lower it.</p>
      {failed ? <AlertLine tone="bad" words={failed} /> : null}
      {rules ? (
        <>
          <table>
            <thead><tr><th scope="col">Level</th><th scope="col">Wind gusts</th><th scope="col">Rain</th><th scope="col">Snow</th></tr></thead>
            <tbody>
              {tableRows(rules).map((r) => (
                <tr key={r.level}><th scope="row">{r.word}</th><td>{r.wind}</td><td>{r.rain}</td><td>{r.snow}</td></tr>
              ))}
            </tbody>
          </table>
          <h3>Load weight</h3>
          <ul>{loadLines(rules).map((l) => <li key={l}>{l}</li>)}</ul>
        </>
      ) : !failed ? <p className="ui-hint">Loading the rules…</p> : null}
      <h3>Which route is recommended</h3>
      <p>Fewest No Travel miles first, then fewest Severe miles, then fewest High miles, then the lowest average risk, then the shortest time.</p>
    </Dialog>
  );
}
