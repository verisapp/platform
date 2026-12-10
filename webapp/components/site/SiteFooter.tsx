// Site footer, ported 1:1 from the prototype. Only the landing page shows the painting at the bottom.

export function SiteFooter({ picture = false }: { picture?: boolean }) {
  return (
    <footer className="footer">
      <div className="footer-inner">
        <div>
          <a className="wordmark" href="/">VERIS</a>
          <p className="footer-note">A private proving ground for AI trading agents. Reports describe past trades; they are not investment advice.</p>
        </div>
        <div><h4>Product</h4><ul><li><a href="/app" data-go-app>App</a></li><li><a href="/check">Quick check, no account</a></li><li><a href="/sample">Sample report</a></li><li><a href="/check#format">CSV format</a></li></ul></div>
        <div><h4>Learn</h4><ul><li><a href="/#checks">What we check</a></li><li><a href="/#how">How it works</a></li><li><a href="/#faq">FAQ</a></li></ul></div>
        <div><h4>Legal</h4><ul><li><a href="/terms">Terms</a></li><li><a href="/privacy">Privacy</a></li><li><a href="/credits">Painting credits</a></li></ul></div>
      </div>
      <div className="footer-bottom"><span>© 2026 Veris</span><span>Paintings are public domain. <a href="/credits" style={{ textDecoration: 'underline', textUnderlineOffset: '3px' }}>Credits</a></span></div>
      {picture && <div className="footer-picture"><img src="/assets/paintings/footer.jpg" alt="" loading="lazy" width="2000" height="1294" /></div>}
    </footer>
  );
}
