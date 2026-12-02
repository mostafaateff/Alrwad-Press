import { useTranslation } from 'react-i18next';
import { PageHeader } from '../../components/PageHeader';
import { ComingSoon } from '../../components/States';

export default function PlaceholderPage({ navKey }: { navKey: string }) {
  const { t } = useTranslation();
  const title = t(`nav.${navKey}`);
  return (
    <>
      <PageHeader title={title} />
      <ComingSoon title={title} />
    </>
  );
}
