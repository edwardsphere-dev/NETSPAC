export default function ReportPreview() {
  const rows = [
    ['English Language', '42.00', '40.00', '82.00', '1st'],
    ['Mathematics', '38.00', '41.00', '79.00', '2nd'],
    ['Integrated Science', '36.50', '38.00', '74.50', '3rd'],
  ]
  return (
    <div className="rp" aria-label="Sample report card preview">
      <div className="rp-head">
        <div className="rp-logo">N</div>
        <div className="rp-title">
          <strong>SAMPLE BASIC SCHOOL</strong>
          <span>Accra</span>
        </div>
        <div className="rp-pass">Photo</div>
      </div>
      <div className="rp-bar">TERMINAL REPORT SHEET</div>
      <div className="rp-fields">
        <span>NAME: <b>Sample Learner</b></span>
        <span>CLASS: <b>BASIC 6</b></span>
        <span>TERM: <b>ONE</b></span>
        <span>POSITION: <b>2</b></span>
      </div>
      <table className="rp-table">
        <thead>
          <tr><th>Subject</th><th>Class 50%</th><th>Exam 50%</th><th>Total</th><th>Pos.</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]}>
              <td className="l">{r[0]}</td><td>{r[1]}</td><td>{r[2]}</td><td><b>{r[3]}</b></td><td>{r[4]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="rp-foot">Sample data for illustration only</div>
    </div>
  )
}