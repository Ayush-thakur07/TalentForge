function MentorBrandPanel() {
  return (
    <aside className="mentor-brand-panel">
      <a className="mentor-brand-logo" href="/" aria-label="TalentForge home">
        <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" />
        <span>TalentForge</span>
      </a>

      <div className="mentor-brand-copy">
        <p className="mentor-eyebrow">FACULTY MENTOR NETWORK</p>
        <h1>Verify Real Engineering. Save Hours.</h1>
      </div>

      <section className="mentor-evidence-card" aria-label="Example evidence card">
        <div className="mentor-evidence-heading">
          <span>3-Minute Evidence Card</span>
          <span className="mentor-evidence-badge">
            <i className="bi bi-patch-check-fill" aria-hidden="true" />
            Viva Passed
          </span>
        </div>
        <div className="mentor-repo-title">
          <i className="bi bi-github" aria-hidden="true" />
          <span>GitHub Commit Split</span>
        </div>
        <div className="mentor-contributor">
          <div><span>Contributor A</span><strong>68%</strong></div>
          <span className="mentor-contribution-track"><span style={{ width: "68%" }} /></span>
        </div>
        <div className="mentor-contributor">
          <div><span>Contributor B</span><strong>32%</strong></div>
          <span className="mentor-contribution-track"><span style={{ width: "32%" }} /></span>
        </div>
        <p className="mentor-evidence-footnote">Repository activity and viva evidence, together.</p>
      </section>

      <ul className="mentor-benefits">
        <li>
          <i className="bi bi-github" aria-hidden="true" />
          <span>Spot real contributors with GitHub commit splits</span>
        </li>
        <li>
          <i className="bi bi-patch-check" aria-hidden="true" />
          <span>Run 2-minute code-grounded vivas</span>
        </li>
        <li>
          <i className="bi bi-file-earmark-bar-graph" aria-hidden="true" />
          <span>Export NAAC/NBA accreditation reports in 1 click</span>
        </li>
      </ul>

      <p className="mentor-privacy-note">
        <i className="bi bi-shield-lock" aria-hidden="true" />
        Approved mentors only view cohorts and student projects assigned to them.
      </p>
    </aside>
  );
}

export default MentorBrandPanel;
