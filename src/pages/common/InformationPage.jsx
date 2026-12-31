import { Link, useParams } from 'react-router-dom';

const pages = {
  terms: ['Terms of Service', 'CROW provides educational discovery, preparation tools and learning spaces. Use the service lawfully, respect other learners and share only material you have permission to share. Availability may change.'],
  privacy: ['Privacy Policy', 'CROW stores account details, preferences, preparation records and content you choose to upload. Preparation and documents are private by default. Review sharing settings before making a profile or content public. Live sessions use a media provider to transmit audio, video and screen shares to authorized participants.'],
  community: ['Community Guidelines', 'Keep discussions educational and respectful. Credit sources, avoid harassment and misleading recruitment notices, and use reporting tools for inappropriate content. Moderators may restrict content under the platform rules.'],
  copyright: ['Copyright and content reports', 'Report a specific post or listing using its report control. Include the content location and a clear reason. Upload only material you have rights to share. A formal copyright contact and review process require founder approval.'],
  support: ['Contact and Support', 'For account settings, use Account Settings. For content concerns, use the report control on the relevant item. A verified support contact will be published before launch.'],
  deletion: ['Account deletion', 'Signed-in users can request account deletion in Account Settings. Access may be restricted while the request is reviewed. Retention and deletion schedules require owner approval; financial and security records may need separate handling.'],
  payments: ['Payment, cancellation and refund policies', 'CROW Free Early Access does not offer real payments, withdrawals or settlements. Future commercial terms, cancellation and refund procedures require review before activation.'],
};

export function InformationPage() {
  const { page } = useParams();
  const content = Object.hasOwn(pages,page) ? pages[page] : null;
  return <main className="mx-auto max-w-3xl space-y-5 px-4 py-8">
    <Link to="/" className="underline">Return to CROW</Link>
    {content ? <><p className="text-sm">Draft · pending founder and legal review</p><h1 className="text-2xl font-bold">{content[0]}</h1><p>{content[1]}</p></> : <h1>Page unavailable</h1>}
    <nav aria-label="Platform information" className="flex flex-wrap gap-4">{Object.entries(pages).map(([key,[title]]) => <Link className="underline" key={key} to={'/information/'+key}>{title}</Link>)}</nav>
  </main>;
}
