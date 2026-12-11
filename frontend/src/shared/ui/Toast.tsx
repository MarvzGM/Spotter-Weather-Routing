// A short status toast (MUI Snackbar, drawn as the boards' dark pill): read out politely, gone after 3 s.
import Snackbar from '@mui/material/Snackbar';

export function Toast({ words, onClose }: { words: string | null; onClose: () => void }) {
  return (
    <Snackbar open={!!words} autoHideDuration={3000} onClose={(_e, reason) => { if (reason !== 'clickaway') onClose(); }}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
      <div className="ui-toast" role="status" data-part="toast">{words}</div>
    </Snackbar>
  );
}
