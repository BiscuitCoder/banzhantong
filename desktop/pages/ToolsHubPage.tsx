import { Link } from 'react-router-dom';
import { Icon } from '../../app/shared';
import { useWorkspace } from '../../app/workspace';

export default function ToolsHubPage() {
  const { albumId } = useWorkspace();
  const suffix = albumId ? '?album=' + albumId : '';
  return (
    <>
      <section className="page-heading">
        <h1>常用工具</h1>
      </section>
      <div className="tools-grid">
        <Link className="panel tool-tile" to={'/rename' + suffix}>
          <span className="tool-tile-icon" aria-hidden="true">
            <Icon name="edit" size={20} />
          </span>
          <span className="tool-tile-body">
            <strong>批量重命名</strong>
            <small>模板编号、前后缀与查找替换，支持实时预览</small>
          </span>
          <span className="tool-tile-arrow" aria-hidden="true">
            →
          </span>
        </Link>
        <Link className="panel tool-tile" to={'/convert' + suffix}>
          <span className="tool-tile-icon" aria-hidden="true">
            <Icon name="rotate" size={20} />
          </span>
          <span className="tool-tile-body">
            <strong>批量改格式与压缩</strong>
            <small>互转 JPG / PNG / WebP，调节画质与长边尺寸</small>
          </span>
          <span className="tool-tile-arrow" aria-hidden="true">
            →
          </span>
        </Link>
        <Link className="panel tool-tile" to={'/watermark' + suffix}>
          <span className="tool-tile-icon" aria-hidden="true">
            <Icon name="eraser" size={20} />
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
