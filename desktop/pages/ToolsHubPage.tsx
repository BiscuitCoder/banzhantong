import { Link } from 'react-router-dom';
import { Icon } from '../../app/shared';
import { useWorkspace } from '../../app/workspace';

export default function ToolsHubPage() {
  const { albumId } = useWorkspace();
  return (
    <>
      <section className="page-heading">
        <h1>常用工具</h1>
      </section>
      <div className="tools-grid">
        <Link className="panel tool-tile" to={'/watermark?album=' + albumId}>
          <span className="tool-tile-icon" aria-hidden="true">
            <Icon name="expand" size={24} />
          </span>
          <span className="tool-tile-body">
            <strong>豆包水印去除</strong>
            <small>批量预览修复效果并替换相册原图引用</small>
          </span>
          <span className="tool-tile-arrow" aria-hidden="true">
            →
          </span>
        </Link>
      </div>
    </>
  );
}
