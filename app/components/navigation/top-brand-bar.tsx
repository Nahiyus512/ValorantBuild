type TopBrandBarProps = {
  onBack?: () => void;
  weaponName?: string;
  onClearData: () => void;
  onShare: () => void;
  onShuffle: () => void;
  canUndo: boolean;
  onRank: () => void;
};

export function TopBrandBar({
  onBack,
  weaponName,
  onClearData,
  onShare,
  onRank,
  onShuffle,
  canUndo,
}: TopBrandBarProps) {
  return (
    <header className="home-bar shared-topbar">
      {onBack && (
        <button className="top-return" onClick={onBack}>
          <span>&lt;</span> 返回
        </button>
      )}
      {weaponName && <span className="top-weapon">{"//"} {weaponName}</span>}
      <button className="top-shuffle" onClick={onShuffle} title={canUndo ? "恢复随机搭配前的皮肤" : "随机更换全部皮肤，保留挂饰和卡面"}>
        {canUndo ? "撤销搭配" : "随机搭配"}
      </button>
      <button className="top-rank" onClick={onRank}>排行</button>
      <div className="home-mark">无畏契约</div>
      <button className="top-export" onClick={onShare}>分享</button>
      <button className="collection-reset" onClick={onClearData}>清空数据</button>
    </header>
  );
}
