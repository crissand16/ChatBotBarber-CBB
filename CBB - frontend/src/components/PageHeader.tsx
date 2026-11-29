import type { PageHeaderProps } from '../interfaces/PageHeaderInter';
import styles from './PageHeader.module.css';

function PageHeader({ eyebrow, title, description, actions }: PageHeaderProps) {
  return (
    <header className={styles.pageHeader}>
      <div className={styles.pageHeaderText}>
        {eyebrow && <span className={styles.pageEyebrow}>{eyebrow}</span>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>

      {actions && <div className={styles.pageHeaderActions}>{actions}</div>}
    </header>
  );
}

export default PageHeader;
