import React, { useState, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';
import QRCode from 'qrcode'; // 确保在文件顶部引入
import toast, { Toaster } from 'react-hot-toast'; // 【新增：引入标准 Toast 库】
import { DndContext, closestCenter, PointerSensor, TouchSensor, useSensor, useSensors } from '@dnd-kit/core';
import { arrayMove, SortableContext, verticalListSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

const rawSupabaseUrl = 'https://muwzdigtehcperweliyg.supabase.co/rest/v1/'; 
const supabaseKey = 'sb_publishable_SGHvdmqpvo3Z6GekTtk4cA_PcvbDGpd';
const supabaseUrl = rawSupabaseUrl.replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '');
const supabase = createClient(supabaseUrl, supabaseKey);

// ==========================================
// 【常量】：默认 NOEY 报价条款模板
// ==========================================
const DEFAULT_TERMS = `一、合同与确认
1.1 本报价单经甲乙双方确认后，与正式合同具有同等法律效力。
1.2 本报价所对应的设计方案、结构图纸及清单为本报价单的重要组成部分。
1.3 甲方须在确认设计方案及报价内容无误后签字确认，确认后双方不得单方面更改。
1.4 如需调整方案或产品内容，须经双方协商一致，并重新确认图纸及报价后方可执行。
1.5 因单方擅自更改设计或图纸所产生的延期或额外费用，由变更方承担。
1.6 如设计图纸由甲方提供，甲方须确保图纸准确无误，否则因图纸问题导致的一切后果由甲方承担。
1.7 本报价有效期为 7天，超期需重新确认价格。
二、产品与质量说明
2.1 所有产品均按确认图纸进行生产。
2.2 板材、铝型材、实木、台面等材料因天然或工艺原因，颜色及纹理存在轻微差异，属正常现象，不视为质量问题。
2.3 产品与样品之间存在合理色差及纹理差异，乙方保证整体效果相似即视为合格。
2.4 产品尺寸允许存在 ±2%误差范围，属行业合理标准，不视为质量问题。
2.5 效果图及展示图片仅供参考，最终以确认的结构图及清单为准。
三、安装与现场责任
3.1 安装前，甲方需提供完整的水、电、燃气等管线走位信息或明确标识。
3.2 如因甲方未提供或标识不清导致施工过程中产生损坏，相关责任由甲方承担。
3.3 安装现场需具备基本施工条件，否则产生的额外费用由甲方承担。
3.4 所有尺寸以现场最终复尺为准。
四、付款与交付
4.1 订单确认后，甲方需支付总金额的 50%作为定金。
4.2 出货前三天需支付 40%货款，否则乙方有权暂停发货。
4.3 安装完成并验收无误后，支付剩余尾款。
4.4 若订单金额低于 ¥5000，需全额付款后方可生产。
4.5 生产周期自确认最终图纸并支付定金后次日开始计算，周期为约 25个自然日（具体以实际工艺为准）。
五、价格与配置说明
5.1 本报价已包含标准五金配置（如普通铰链、普通三节轨、基础拉手、衣通等）。
5.2 非标五金或升级配置需另行计价。
5.3 厨房电器、水槽、拉篮等厨具不包含在本报价内，如需代购或安装需另行收费。
5.4 抽屉配置规则：每延米柜体默认包含1个普通抽屉（宽≤650mm），超出部分：¥120/个。
5.5 推拉门缓冲器：¥280/个（每扇门需根据开启方式配置）。
5.6 柜体计价规则：高度 <1m：按延米计价，高度 ≥1m：按平方米计价，最低计价单位：1㎡。
5.7 特殊异型结构、复杂工艺另行报价。
六、费用与售后说明
6.1 本报价为未含税价格，如需开票加收 6%税费。
6.2 本报价包含中山范围内配送及安装费用。
6.3 无电梯或特殊搬运环境产生的费用另行收取。
6.4 柜类产品质保 2年，五金件质保 1年。
6.5 提供终身有偿维护服务。`;

// ==========================================
// 【常量】：台面配置默认安全结构
// ==========================================
const DEFAULT_COUNTERTOP = {
  enabled: false,
  material: '',
  type: '',
  model: '',     
  brand: '',   
  thickness: '',
  calculationType: '',
  quantity: 0,
  unit: 'm',
  unitPrice: 0,
  unit_price: 0,
  adjustment: 0, 
  remark: '',
  specialItems: [], // 【新增】特殊工艺费数组
  subtotal: 0
};

// ==========================================
// 【模块级复用】：定制板件只读计算辅助函数（供内部预览、PDF 与客户分享端共用）
// ==========================================
const computePanelDetailsReadOnly = (panel, fallbackMinArea = 0.1) => {
  const result = {
    singleActualArea: 0,
    singleBillableArea: 0,
    totalBillableArea: 0,
    qty: 0,
    finalUnitPrice: 0,
    panelBaseCost: 0,
    panelUpgradeCost: 0,
    panelTotalCost: 0,
    calculatedUpgrades: []
  };
  if (!panel) return result;

  const w = parseFloat(panel.width) || 0;
  const h = parseFloat(panel.height) || 0;
  const qty = Math.max(0, parseFloat(panel.qty) || 0);
  const minArea = (panel.snap_min_area !== undefined && panel.snap_min_area !== null && panel.snap_min_area !== '')
    ? parseFloat(panel.snap_min_area)
    : (parseFloat(fallbackMinArea) || 0.1);

  result.qty = qty;
  if (w > 0 && h > 0 && qty > 0) {
    result.singleActualArea = (w * h) / 1000000;
    result.singleBillableArea = Math.max(result.singleActualArea, minArea);
    result.totalBillableArea = result.singleBillableArea * qty;
  }

  const baseDoorPrice = parseFloat(panel.snap_door_base_price) || 0;
  const adj = parseFloat(panel.door_unit_adjustment) || 0;
  result.finalUnitPrice = baseDoorPrice + adj;
  result.panelBaseCost = result.totalBillableArea * result.finalUnitPrice;

  let upgTotal = 0;
  result.calculatedUpgrades = (panel.upgrades || []).map(upg => {
    const inputQty = parseFloat(upg.input_quantity) || 0;
    const snapOriginalPrice = parseFloat(upg.snap_original_unit_price) || 0;
    const priceAdj = parseFloat(upg.unit_price_adjustment) || 0;
    const snapFinalPrice = snapOriginalPrice + priceAdj;
    const minQty = parseFloat(upg.minimum_quantity) || 0;

    let calcQty = inputQty;
    if (upg.calculation_type === '按柜宽自动算') {
      const sysCalc = w / 1000;
      calcQty = inputQty > 0 ? Math.max(inputQty, minQty) : sysCalc;
    } else if (upg.upgrade_effect_type === 'replace') {
      const baseArea = (upg.manual_door_area !== '' && upg.manual_door_area !== null && !isNaN(parseFloat(upg.manual_door_area)))
        ? parseFloat(upg.manual_door_area)
        : result.totalBillableArea;
      calcQty = Math.max(baseArea, minQty);
    } else if (upg.calculation_type !== '人工直接输金额' && upg.upgrade_effect_type !== 'manual') {
      calcQty = Math.max(inputQty, minQty);
    }

    let finalAmount = 0;
    if (upg.calculation_type === '人工直接输金额' || upg.upgrade_effect_type === 'manual') {
      finalAmount = inputQty;
      calcQty = 1;
    } else if (upg.upgrade_effect_type === 'replace' && upg.replace_calculation_mode === 'full_price') {
      finalAmount = calcQty * (snapFinalPrice - baseDoorPrice);
    } else {
      finalAmount = calcQty * snapFinalPrice;
    }

    upgTotal += finalAmount;
    return {
      ...upg,
      calculatedQty: calcQty,
      finalAmount,
      snap_final_unit_price: snapFinalPrice
    };
  });

  result.panelUpgradeCost = upgTotal;
  result.panelTotalCost = result.panelBaseCost + result.panelUpgradeCost;
  return result;
};

const getPanelsDisplaySummary = (rawPanels, fallbackMinArea = 0.1) => {
  const sortedPanels = Array.isArray(rawPanels)
    ? [...rawPanels].sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
    : [];

  const rows = sortedPanels.map((panel, idx) => ({
    panel,
    seq: idx + 1,
    calc: computePanelDetailsReadOnly(panel, fallbackMinArea)
  }));

  const totalQty = rows.reduce((sum, r) => sum + (Number(r.calc.qty) || 0), 0);
  const totalArea = rows.reduce((sum, r) => sum + (Number(r.calc.totalBillableArea) || 0), 0);
  const baseTotal = rows.reduce((sum, r) => sum + (Number(r.calc.panelBaseCost) || 0), 0);

  const upgMap = new Map();
  rows.forEach(({ calc }) => {
    calc.calculatedUpgrades.forEach(upg => {
      const unitPrice = upg.snap_final_unit_price || 0;
      const unit = upg.unit || '项';
      const key = `${upg.name}__${unit}__${unitPrice.toFixed(2)}__${upg.calculation_type || ''}`;
      if (upgMap.has(key)) {
        const existing = upgMap.get(key);
        existing.totalQty += Number(upg.calculatedQty || 0);
        existing.totalAmount += Number(upg.finalAmount || 0);
      } else {
        upgMap.set(key, {
          key,
          name: upg.name,
          unit,
          unitPrice,
          calculation_type: upg.calculation_type,
          totalQty: Number(upg.calculatedQty || 0),
          totalAmount: Number(upg.finalAmount || 0)
        });
      }
    });
  });

  const mergedUpgrades = Array.from(upgMap.values());
  const totalUpgradeQty = mergedUpgrades.reduce((sum, u) => sum + (Number(u.totalQty) || 0), 0);
  const formattedUpgradeQty = Number.isInteger(totalUpgradeQty) ? totalUpgradeQty : totalUpgradeQty.toFixed(2);
  const uniqueUpgradeUnits = Array.from(new Set(mergedUpgrades.map(u => (u.unit || '').trim()).filter(Boolean)));
  const upgradeQtyDisplay = uniqueUpgradeUnits.length === 1
    ? `${formattedUpgradeQty} ${uniqueUpgradeUnits[0]}`
    : `${formattedUpgradeQty}`;
  const upgradesTotal = mergedUpgrades.reduce((sum, u) => sum + (Number(u.totalAmount) || 0), 0);
  const combinedTotal = baseTotal + upgradesTotal;

  return {
    hasPanels: rows.length > 0,
    rows,
    totalQty,
    totalArea,
    baseTotal,
    mergedUpgrades,
    totalUpgradeQty,
    upgradeQtyDisplay,
    upgradesTotal,
    combinedTotal
  };
};
// ==========================================
// 【组件】：统一规范的条款渲染引擎 (支持 PDF 与移动端)
// ==========================================
const RenderTermsBlock = ({ content }) => {
  if (!content) return null;
  return (
    <div className="px-6 md:px-16 print:px-8 py-8 print:py-4 bg-white border-t border-gray-200 page-break-inside-avoid">
      <div className="flex justify-center items-center mb-6 print:mb-3">
         <div className="h-px bg-gray-200 w-12 md:w-24"></div>
         <h3 className="mx-4 text-sm font-black text-gray-800 tracking-widest uppercase">报价条款 Terms & Conditions</h3>
         <div className="h-px bg-gray-200 w-12 md:w-24"></div>
      </div>
      <div className="text-[12px] print:text-[10px] text-gray-600 leading-relaxed print:leading-normal max-w-4xl mx-auto space-y-1.5">
        {content.split('\n').map((line, idx) => {
          const text = line.trim();
          if (!text) return null;
          // 智能识别大标题并加粗放大
          const isTitle = /^[一二三四五六七八九十]、/.test(text);
          return (
            <div key={idx} className={`${isTitle ? 'font-black text-gray-900 text-[13px] print:text-[11px] mt-5 print:mt-2 mb-2' : 'pl-2 md:pl-4'}`}>
              {text}
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ==========================================
// 【终极版】：强制全屏横向原生签字引擎 (CSS硬件级旋转 + 反向坐标映射)
// ==========================================
const NativeSignaturePad = ({ onSave, onClear }) => {
  const canvasRef = React.useRef(null);
  const containerRef = React.useRef(null);
  
  const [isFullscreen, setIsFullscreen] = React.useState(false);
  const [isDrawing, setIsDrawing] = React.useState(false);
  const [pointsCount, setPointsCount] = React.useState(0);
  const [firstStrokeTime, setFirstStrokeTime] = React.useState(null);
  const [screenSize, setScreenSize] = React.useState({ w: window.innerWidth, h: window.innerHeight });

  // 动态监听尺寸更新，解决软键盘等因素引起的重算
  const updateScreenSize = React.useCallback(() => {
    setScreenSize({ w: window.innerWidth, h: window.innerHeight });
  }, []);

  // 检测是否处于需要强制旋转的竖屏状态
  const isForceLandscape = isFullscreen && screenSize.w < screenSize.h;

  React.useEffect(() => {
    if (isFullscreen) {
      updateScreenSize();
      window.addEventListener('resize', updateScreenSize);
      window.addEventListener('orientationchange', updateScreenSize);
      return () => {
        window.removeEventListener('resize', updateScreenSize);
        window.removeEventListener('orientationchange', updateScreenSize);
      };
    }
  }, [isFullscreen, updateScreenSize]);

  // 高精度画布初始化引擎
  const initCanvas = React.useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    let backupCanvas = null;
    if (canvas.width > 0 && canvas.height > 0 && pointsCount > 0) {
      backupCanvas = document.createElement('canvas');
      backupCanvas.width = canvas.width;
      backupCanvas.height = canvas.height;
      backupCanvas.getContext('2d').drawImage(canvas, 0, 0);
    }

    // 【核心修复】：必须使用自身未被 CSS transform 扭曲过的真实逻辑尺寸 clientWidth/clientHeight
    const logicalWidth = container.clientWidth;
    const logicalHeight = container.clientHeight;
    const dpr = window.devicePixelRatio || 1; 

    canvas.width = logicalWidth * dpr;
    canvas.height = logicalHeight * dpr;
    ctx.scale(dpr, dpr);

    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#000000';

    if (backupCanvas) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0); 
      ctx.drawImage(backupCanvas, 0, 0);
      ctx.restore();
    }
  }, [pointsCount]);

  React.useEffect(() => {
    if (isFullscreen) {
      const timer = setTimeout(initCanvas, 100);
      window.addEventListener('resize', initCanvas);
      window.addEventListener('orientationchange', initCanvas);
      return () => {
        clearTimeout(timer);
        window.removeEventListener('resize', initCanvas);
        window.removeEventListener('orientationchange', initCanvas);
      };
    }
  }, [isFullscreen, initCanvas]);

  // ================= 现代 PointerEvent 统一事件与逆向坐标映射 =================
  const getCoordinates = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    let x, y;
    if (isForceLandscape) {
       // 【神奇の坐标变换】：物理Y等于逻辑X，物理屏幕右端等于逻辑Y起点
       x = e.clientY - rect.top;
       y = rect.right - e.clientX;
    } else {
       // 正常横屏或PC端普通状态
       x = e.clientX - rect.left;
       y = e.clientY - rect.top;
    }
    return { x, y };
  };

  const handlePointerDown = (e) => {
    e.preventDefault();
    canvasRef.current.setPointerCapture(e.pointerId); 
    setIsDrawing(true);
    if (!firstStrokeTime) setFirstStrokeTime(Date.now());
    const ctx = canvasRef.current.getContext('2d');
    const { x, y } = getCoordinates(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    setPointsCount(prev => prev + 1);
  };

  const handlePointerMove = (e) => {
    e.preventDefault();
    if (!isDrawing) return;
    const ctx = canvasRef.current.getContext('2d');
    const { x, y } = getCoordinates(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    setPointsCount(prev => prev + 2);
  };

  const handlePointerUp = (e) => {
    e.preventDefault();
    setIsDrawing(false);
    canvasRef.current.releasePointerCapture(e.pointerId);
  };

  // ================= 业务动作逻辑 =================
  const openFullscreen = () => {
    setIsFullscreen(true);
  };

  const closeFullscreen = () => {
    if (pointsCount > 0) {
      if (!window.confirm('您有未提交的签名，确认退出吗？退出将清空当前笔迹。')) return;
    }
    setIsFullscreen(false);
    clearCanvas();
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    setPointsCount(0);
    setFirstStrokeTime(null);
    if (onClear) onClear();
  };

  const handleConfirm = () => {
    if (pointsCount < 50) {
      alert('⚠️ 签名笔画过于简单，请使用正楷完整签署姓名！');
      return;
    }
    const drawTime = (Date.now() - firstStrokeTime) / 1000;
    if (drawTime < 1.5) {
      alert('⚠️ 签名过程过快，请认真签署确认单。');
      return;
    }
    // 尽管外壳视觉旋转了 90度，由于 Canvas 的逻辑坐标与分辨率是按横屏模式初始化的
    // 所以导出的 Base64 图片天然就是正确的“水平签名图片”，完美融入 PDF！
    onSave(canvasRef.current.toDataURL('image/png'));
  };

  // 1. 正常嵌入卡片入口：白底/无Emoji/极简商务化
  if (!isFullscreen) {
    return (
      <div className="w-full flex flex-col items-center">
        <button 
          onClick={openFullscreen} 
          className="w-full py-10 bg-white border border-gray-200 rounded-2xl flex flex-col items-center justify-center hover:bg-gray-50 transition-colors shadow-sm"
        >
          <span className="text-sm font-black text-gray-900 tracking-widest uppercase mb-2">点击进入全屏签字</span>
          <span className="text-[11px] text-gray-500 font-bold">请横向握持手机，完整签署姓名</span>
        </button>
      </div>
    );
  }

  // 2. 强制横屏布局 (动态 CSS Transform)
  const wrapperStyle = isForceLandscape ? {
    position: 'fixed',
    top: 0,
    left: 0,
    width: `${screenSize.h}px`,
    height: `${screenSize.w}px`,
    transformOrigin: 'top left',
    transform: 'rotate(90deg) translateY(-100%)',
    zIndex: 9999,
  } : {
    position: 'fixed',
    inset: 0,
    width: '100%',
    height: '100%',
    zIndex: 9999,
  };

  return (
    <div style={wrapperStyle} className="bg-gray-100 flex flex-row selection:bg-transparent">
      
      {/* 左侧：画布核心区域 (85%空间，预留四周边距避让刘海和安全区) */}
      <div className="flex-1 p-4 md:p-6 flex items-center justify-center relative">
        <div ref={containerRef} className="w-full h-full bg-white rounded-2xl shadow-sm border border-gray-200 relative overflow-hidden touch-none">
          
          {/* 空白占位文字 */}
          {pointsCount === 0 && (
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none select-none px-4 text-center">
              <div className="text-xl md:text-2xl font-bold text-gray-300 mb-2 tracking-widest">客户手写签名区域</div>
              <div className="text-xs md:text-sm font-medium text-gray-300 tracking-wider">（请完整签署姓名）</div>
            </div>
          )}

          <canvas
            ref={canvasRef}
            className="absolute inset-0 w-full h-full touch-none cursor-crosshair"
            style={{ touchAction: 'none' }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onPointerOut={handlePointerUp}
          />
        </div>
      </div>

      {/* 右侧：操作按钮栏 (15%空间，纵向紧凑排列，避让底部条) */}
      <div className="w-[110px] md:w-[150px] bg-white border-l border-gray-200 shadow-[-5px_0_15px_rgba(0,0,0,0.03)] flex flex-col items-center justify-center p-3 md:p-4 gap-3 md:gap-4 shrink-0 pb-safe-right">
        <button 
          onClick={closeFullscreen} 
          className="w-full py-4 md:py-5 bg-white border border-gray-300 text-gray-600 font-bold text-xs md:text-sm rounded-xl hover:bg-gray-50 transition-colors shrink-0"
        >
          取消
        </button>
        <button 
          onClick={clearCanvas} 
          className="w-full py-4 md:py-5 bg-gray-100 text-gray-700 font-bold text-xs md:text-sm rounded-xl hover:bg-gray-200 transition-colors shrink-0"
        >
          重写
        </button>
        <button
          onClick={handleConfirm}
          disabled={pointsCount < 50}
          className={`w-full flex-1 min-h-[100px] flex items-center justify-center font-bold text-xs md:text-sm rounded-xl shadow-lg transition-all ${
            pointsCount < 50
              ? 'bg-gray-300 text-gray-500 cursor-not-allowed opacity-70'
              : 'bg-black text-white hover:bg-gray-800 active:scale-[0.98]'
          }`}
        >
          <span>确认<br/><span className="mt-1 block">并提交</span></span>
        </button>
      </div>
    </div>
  );
};

// ==========================================
// 【新增】：支持触摸与手柄的高级拖拽柜体组件
// ==========================================
const SortableCabinetItem = ({ cab, isActive, onActivate, onCopy, onDelete }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: cab.id });
  
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 50 : 1,
    position: 'relative'
  };

  return (
    <div 
      ref={setNodeRef} 
      style={style} 
      className={`p-3 rounded-xl border-2 group flex gap-3 transition-colors ${isActive ? 'bg-white border-black shadow-md' : 'bg-white border-transparent'}`}
    >
      {/* 拖拽专用手柄：只有按住这里才能拖，彻底防误触 */}
      <div
        {...attributes}
        {...listeners}
        className="flex items-center justify-center text-gray-300 hover:text-black cursor-grab active:cursor-grabbing px-1"
        style={{ touchAction: 'none' }} // 关键：禁用触摸默认滚动，允许平板拖拽
      >
        <span className="text-2xl leading-none">≡</span>
      </div>

      {/* 柜体主体内容：点击正常触发激活选中 */}
      <div className="flex-1 cursor-pointer relative" onClick={onActivate}>
        <div className="flex justify-between items-start mb-2">
          <div className="font-bold text-sm">{cab.space}{cab.cabinetType}</div>
          
          <div className="hidden group-hover:flex gap-1 absolute right-0 top-0 bg-white rounded p-1 shadow-sm border border-gray-100 z-10">
            <button onClick={(e) => { e.stopPropagation(); onCopy(e, cab); }} className="text-blue-600 text-[10px] px-1 font-bold">复制</button>
            <button onClick={(e) => { e.stopPropagation(); onDelete(e, cab.id); }} className="text-rose-600 text-[10px] px-1 font-bold">删除</button>
          </div>
        </div>
        <div className="text-xs font-mono text-gray-500 bg-gray-100 px-2 py-1 rounded inline-block">
          {cab.width || 0} × {cab.height || 0} × {cab.depth || 0}
        </div>
      </div>
    </div>
  );
};
// ==========================================
// 【新增】：独立定制板件的高级拖拽组件
// ==========================================
const SortablePanelItem = ({ panel, isActive, onActivate, onCopy, onDelete }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: panel.id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 50 : 1,
    position: 'relative'
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`p-3 rounded-xl border-2 group flex gap-3 transition-colors ${isActive ? 'bg-white border-black shadow-md' : 'bg-white border-transparent'}`}
    >
      <div
        {...attributes}
        {...listeners}
        className="flex items-center justify-center text-gray-300 hover:text-black cursor-grab active:cursor-grabbing px-1"
        style={{ touchAction: 'none' }}
      >
        <span className="text-2xl leading-none">≡</span>
      </div>

      <div className="flex-1 cursor-pointer relative" onClick={onActivate}>
        <div className="flex justify-between items-start mb-1.5">
          <div className="font-bold text-sm text-gray-900 pr-14 truncate">
            {panel.name || '未命名板件'}
          </div>
          <div className="hidden group-hover:flex gap-1 absolute right-0 top-0 bg-white rounded p-1 shadow-sm border border-gray-100 z-10">
            <button onClick={(e) => { e.stopPropagation(); onCopy(e, panel); }} className="text-blue-600 text-[10px] px-1 font-bold">复制</button>
            <button onClick={(e) => { e.stopPropagation(); onDelete(e, panel.id); }} className="text-rose-600 text-[10px] px-1 font-bold">删除</button>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs font-mono text-gray-500">
          <span className="bg-gray-100 px-2 py-0.5 rounded">{panel.width || 0} × {panel.height || 0}</span>
          <span className="bg-gray-100 px-2 py-0.5 rounded">×{panel.qty || 1}</span>
          {panel.open_direction && <span className="text-[10px] text-gray-600 font-sans font-bold">{panel.open_direction}</span>}
        </div>
      </div>
    </div>
  );
};
// ==========================================
// 【新增】：工艺专属的高级拖拽组件
// ==========================================
const SortableUpgradeItem = ({ upg, calced, onRemove }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: upg.id });
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1, position: 'relative', zIndex: isDragging ? 50 : 1 };
  const isChild = !!upg.parent_record_id;

  return (
    <div ref={setNodeRef} style={style} className={`bg-gray-50 border p-3 rounded-xl flex justify-between items-center ${isChild ? 'bg-gray-50/50 pl-8 border-l-2 border-gray-200' : ''}`}>
      <div className="flex items-center gap-3">
        {/* 专属拖拽手柄：支持平板触摸 */}
        <div {...attributes} {...listeners} className="cursor-grab active:cursor-grabbing text-gray-400 hover:text-black px-2" style={{ touchAction: 'none' }}>
          <span className="text-xl leading-none">☰</span>
        </div>
        <div>
          <div className="font-bold text-sm flex items-center gap-2">
            {isChild ? '↳ ' : ''}{upg.name}
            {upg.remark && <span className="text-rose-500 font-normal ml-1">（{upg.remark}）</span>}
            <span className="text-[10px] bg-white border px-1 rounded">{upg.type === 'custom' ? '临时项' : upg.category}</span>
          </div>
          <div className="text-xs text-gray-500 mt-1">
            原始价: ¥{upg.snap_original_unit_price} 
            {upg.unit_price_adjustment !== 0 && <span className="text-rose-500 ml-1">(调: {upg.unit_price_adjustment > 0 ? '+' : ''}{upg.unit_price_adjustment})</span>}
            <span className="mx-2">|</span>
            计价量: {calced.calculatedQty} {upg.unit} 
            {upg.input_quantity !== calced.calculatedQty && upg.calculation_type !== '人工直接输金额' && <span className="text-amber-500 ml-1">(输入: {upg.input_quantity})</span>}
          </div>
        </div>
      </div>
      <div className="flex items-center gap-4">
        <div className="text-right">
          {upg.upgrade_effect_type === 'replace' && upg.replace_calculation_mode === 'full_price' && <div className="text-[10px] text-rose-500">自动扣底 (¥{calced.snap_base_door_price})</div>}
          <div className="text-lg font-black">¥{calced.finalAmount.toFixed(0)}</div>
        </div>
        <button onClick={() => onRemove(upg.id)} className="text-gray-400 hover:text-rose-600 font-bold px-2">✕</button>
      </div>
    </div>
  );
};

// ==========================================
// 【新增】：系统入口安全拦截组件
// ==========================================
const InternalLogin = ({ onLoginSuccess }) => {
  const [pwd, setPwd] = React.useState('');
  const [showPwd, setShowPwd] = React.useState(false);
  const [loading, setLoading] = React.useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!pwd) return toast.error("请输入系统访问密码");
    setLoading(true);
    try {
      // 绝对安全的后端哈希比对
      const { data: version, error } = await supabase.rpc('verify_internal_access', { input_pwd: pwd });
      if (error) throw error;
      
      // 使用生命周期为“关闭浏览器即销毁”的 sessionStorage 保存验证凭证
      sessionStorage.setItem('noey_session_version', version);
      toast.success("欢迎进入 NOEY QUOTATION");
      onLoginSuccess();
    } catch (err) {
      toast.error("访问拒绝：" + (err.message || "密码错误"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4 font-sans selection:bg-black selection:text-white">
      <div className="max-w-sm w-full bg-white p-8 rounded-3xl shadow-xl border border-gray-100 flex flex-col items-center">
        {/* 【UI修复】：复用主页底部圆形 Logo，尺寸设为 w-16 h-16 (64px) 以满足 55-65px 的要求 */}
        <div className="w-16 h-16 rounded-full bg-white shadow-sm border border-gray-100 flex items-center justify-center p-3 mb-2">
           <img src="/LOGO英版.png" alt="NOEY" className="w-full h-full object-contain opacity-90" />
        </div>
        <h2 className="text-[10px] font-bold tracking-[0.2em] text-gray-400 mb-8 uppercase">Internal Access</h2>
        
        <form onSubmit={handleLogin} className="w-full space-y-4">
          <div className="relative">
            <input 
              type={showPwd ? "text" : "password"} 
              autoFocus
              value={pwd} 
              onChange={e => setPwd(e.target.value)}
              placeholder="请输入系统访问密码"
              className="w-full bg-gray-50 border-2 border-transparent focus:border-black focus:bg-white rounded-xl px-4 py-3 text-sm font-bold outline-none transition-all pr-10"
            />
            <button type="button" onClick={() => setShowPwd(!showPwd)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-black font-bold text-xs">
              {showPwd ? '隐藏' : '查看'}
            </button>
          </div>
          <button type="submit" disabled={loading} className="w-full bg-black text-white font-bold py-3.5 rounded-xl text-sm transition-transform active:scale-95 disabled:bg-gray-400">
            {loading ? '验证中...' : '进入系统'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default function App() {
  // ==========================================
  // 【核心修复1】：在首次 Render 前同步提取 Hash 路由（彻底消除首页闪现）
  // ==========================================
  const currentHash = typeof window !== 'undefined' ? window.location.hash : '';
  const isDirectQuoteView = currentHash.startsWith('#/quote/');
  const directQuoteId = isDirectQuoteView ? currentHash.replace('#/quote/', '') : null;

  // 将 currentView 初始值根据路由同步设定：如果是扫码进入，初始即为 'quote-view'，绝对不给 'home' 渲染的机会
  const [currentView, setCurrentView] = useState(directQuoteId ? 'quote-view' : 'home');
  // 1. 全局状态
  const [currentUser, setCurrentUser] = useState(null);
  // 【修复 1】：统一使用 react-hot-toast 确保即时弹出，不依赖组件渲染周期
  const showToast = (message, type = 'success') => {
    if (type === 'error') {
      toast.error(message);
    } else {
      toast.success(message);
    }
  };
  const [isLoading, setIsLoading] = useState(false);
  const [isInitializing, setIsInitializing] = useState(true);
  const [internalAuth, setInternalAuth] = useState({ isAuthenticated: false, isChecking: true });
  const [clientQuoteId, setClientQuoteId] = useState(null);

  useEffect(() => {
    const initSystemAndAuth = async () => {
      const path = window.location.pathname;
      const hash = window.location.hash;
      let isClientShare = false;
      let qId = null;

      // 1. 客户独立通道解析 (兼容新旧版)
      if (path.startsWith('/quote-view/')) {
        qId = path.replace('/quote-view/', '').replace(/\/$/, '');
        if (qId) {
          window.history.replaceState(null, '', `/#/quote/${qId}`);
          isClientShare = true;
        }
      } else if (hash.startsWith('#/quote/')) {
        qId = hash.replace('#/quote/', '');
        if (qId) isClientShare = true;
      }

      // 核心阻断：客户扫码直接放行至独立组件
      if (isClientShare && qId) {
        setClientQuoteId(qId);
        setCurrentView('client'); 
        setInternalAuth({ isAuthenticated: false, isChecking: false });
        setIsInitializing(false);
        return;
      }

      // 2. 内部安全网关
      const savedVersion = sessionStorage.getItem('noey_session_version');
      if (savedVersion) {
        try {
          const { data: isValid, error } = await supabase.rpc('check_session_version', { client_version: parseInt(savedVersion) });
          if (isValid && !error) {
            setInternalAuth({ isAuthenticated: true, isChecking: false });
            setIsInitializing(false);
            return;
          }
        } catch (err) {
          console.error("Session error", err);
        }
      }

      sessionStorage.removeItem('noey_session_version');
      setInternalAuth({ isAuthenticated: false, isChecking: false });
      setIsInitializing(false);
    };

    initSystemAndAuth();
  }, []);
  
  // 2. 基础数据字典状态
  const [cabinets, setCabinets] = useState([]);
  const [doors, setDoors] = useState([]);
  const [upgrades, setUpgrades] = useState([]);
  const [subUpgrades, setSubUpgrades] = useState([]); // 【V4.08 新增】二级工艺专属状态
  const [rules, setRules] = useState({ 
    id: null, standard_depth: 600, shallow_depth: 295, height_threshold: 1000, minimum_area: 1, minimum_width: 1000,
    panel_min_area: 0.1, depth_overage_enabled: true, depth_calculation_mode: 'ratio'
  });
  // --- Phase 2 新增状态 ---
  const [historyList, setHistoryList] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [previewData, setPreviewData] = useState(null); // 【新增】：存储预览所需的数据
  const [salesOrigin, setSalesOrigin] = useState('home');// 【V4.0 导航优化】：记录 Quote Studio 的来路来源，决定返回按钮去哪
  const [upgradeSearchQuery, setUpgradeSearchQuery] = useState('');// 【新增】：控制工艺弹窗内的独立搜索
  const [shareModal, setShareModal] = useState({ isOpen: false, url: '' }); // 【新增】分享弹窗状态
  
  // 3. 后台管理台专属状态
  const [adminView, setAdminView] = useState('upgrade'); 
  const [adminUpgradeSearch, setAdminUpgradeSearch] = useState(''); // 【新增】：后台工艺管理专属搜索
  const [editId, setEditId] = useState(null); 
  const [adminLoginForm, setAdminLoginForm] = useState({ username: '', password: '' });
  const [passwordForm, setPasswordForm] = useState({ oldPassword: '', newPassword: '', confirmPassword: '' });// === 新增：修改密码表单状态 ===
  const [deleteConfirm, setDeleteConfirm] = useState({ show: false, table: '', id: null, name: '' });
  const [cabinetForm, setCabinetForm] = useState({ name: '', material_type: 'panel', base_price: '', shallow_price: '', no_door_factor: '' });
  const [doorForm, setDoorForm] = useState({ name: '', door_type: '双饰面', surface_finish: '', base_price: '' });
  const [upgradeForm, setUpgradeForm] = useState({
    name: '', upgrade_category: '门板升级', calculation_type: '按面积㎡', 
    upgrade_effect_type: 'add_cost', replace_calculation_mode: 'full_price',
    unit: '㎡', unit_price: '', sort_order: 0, status: true,
    description: '', image_url: '', is_standard_item: false, allow_manual_edit: true,
    combo_type: 'single', upgrade_material: '', upgrade_style: '', upgrade_specification: '',
    minimum_quantity: 0, combo_children: []
  });
  // 【V4.08 新增】二级工艺表单状态与专属方法
  const [editSubId, setEditSubId] = useState(null); // 【新增】二级工艺的编辑状态
  const [subUpgradeForm, setSubUpgradeForm] = useState({
    name: '', calculation_type: '按数量', unit: '', unit_price: '', minimum_quantity: 0, description: ''
  });

  // === 【修复】：将 Hook 移至 React 组件顶层 ===
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } })
  );

  const handleSaveSubUpgrade = async (e) => {
    e.preventDefault();
    if (!editId) return; 
    try {
      const payload = {
        parent_upgrade_id: editId, name: subUpgradeForm.name, calculation_type: subUpgradeForm.calculation_type,
        unit: subUpgradeForm.unit, unit_price: parseFloat(subUpgradeForm.unit_price) || 0,
        upgrade_effect_type: 'add_cost', 
        minimum_quantity: parseFloat(subUpgradeForm.minimum_quantity) || 0, description: subUpgradeForm.description
      };
      
      if (editSubId) {
        await supabase.from('upgrade_sub_items').update(payload).eq('id', editSubId);
        showToast('✅ 二级工艺修改成功');
      } else {
        await supabase.from('upgrade_sub_items').insert([payload]);
        showToast('✅ 新增二级工艺成功');
      }
      
      setSubUpgradeForm({ name: '', calculation_type: '按数量', unit: '', unit_price: '', minimum_quantity: 0, description: '' });
      setEditSubId(null);
      fetchDictionaries();
    } catch (err) { showToast('保存二级工艺失败', 'error'); }
  };
  
  const handleDeleteSubUpgrade = async (id) => {
    if (!window.confirm('确定删除该附属工艺吗？')) return;
    try {
      await supabase.from('upgrade_sub_items').delete().eq('id', id);
      showToast('删除成功');
      fetchDictionaries();
    } catch (err) { showToast('删除失败', 'error'); }
  };

  // 4. 销售工作台专属状态
  const [quoteInfo, setQuoteInfo] = useState({ 
    quoteNo: '', customerName: '', customerPhone: '', deliveryAddress: '', status: '编辑中', terms_content: '',
    discountFinalPrice: '', surcharges: [] // 【新增】订单附加费用数组
  });

  // 2. 紧接着在下方插入附加费用专属状态和核心计算函数
  const [surchargeModal, setSurchargeModal] = useState({
    isOpen: false, editId: null, name: '', calcType: 'fixed', amount: '', qty: 1, unit: '项', percentage: '', remark: ''
  });

  // 【核心引擎】：计算单条附加费用金额 (严格防循环依赖：百分比仅基于基础总价计算)
  const calculateSurchargeAmount = (item, baseTotal) => {
    if (item.calcType === 'fixed') return parseFloat(item.amount) || 0;
    if (item.calcType === 'unit') return (parseFloat(item.qty) || 0) * (parseFloat(item.amount) || 0);
    if (item.calcType === 'percent') return baseTotal * ((parseFloat(item.percentage) || 0) / 100);
    return 0;
  };
  // 【Phase 1 新增】：台面模块仅前端展示状态
  const [countertop, setCountertop] = useState({
    enabled: false, type: '', brand: '', color: '', thickness: '',
    unit: 'm', quantity: 0, unit_price: 0, subtotal: 0
  });
  
  // 台面后台基础库状态
  const [countertopItems, setCountertopItems] = useState([]);
  const [countertopForm, setCountertopForm] = useState({
    name: '', material_type: '石英石', unit: 'm', unit_price: '', brand: '', thickness: '', description: ''
  });
  const [draggedCabinetIdx, setDraggedCabinetIdx] = useState(null);
  const [draggedUpgradeIdx, setDraggedUpgradeIdx] = useState(null);
  const [quoteCabinets, setQuoteCabinets] = useState([]);
  const [activeCabinetId, setActiveCabinetId] = useState(null);
  // === 【新增】：独立定制板件状态与工作台模式切换 ===
  const [quotePanels, setQuotePanels] = useState([]);
  const [activePanelId, setActivePanelId] = useState(null);
  const [activeMode, setActiveMode] = useState('cabinet'); // 'cabinet' | 'panel'
  const [upgradeModal, setUpgradeModal] = useState({
    isOpen: false, activeCategory: '门板升级', selectedItem: null, inputQty: '', inputRemark: '',
    unit_price_adjustment: 0, manual_door_area: '', subInputs: {} // 【新增】保存二级工艺的独立输入数量
  });

  // === 【新增】：临时增项状态 ===
  const [customUpgradeModal, setCustomUpgradeModal] = useState({
    isOpen: false, name: '', price: '', qty: 1, unit: '项', remark: ''
  });

  const handleConfirmAddCustom = () => {
  if (!customUpgradeModal.name) { toast.error("请输入临时项名称"); return; }
  const qty = parseFloat(customUpgradeModal.qty) || 1;
  const price = parseFloat(customUpgradeModal.price) || 0;
  const isPanelMode = activeMode === 'panel' && activePanel;
  const targetUpgrades = isPanelMode ? (activePanel.upgrades || []) : (activeCabinet?.upgrades || []);

  const newItem = {
    id: 'upg-custom-' + Date.now(),
    item_id: null, // 临时项脱离基础库
    name: customUpgradeModal.name, category: '临时项', unit: customUpgradeModal.unit,
    snap_original_unit_price: price, unit_price_adjustment: 0,
    calculation_type: '按数量', // 复用现有按数量算法
    upgrade_effect_type: 'add_cost', replace_calculation_mode: null,
    input_quantity: qty, minimum_quantity: 0, manual_door_area: '',
    remark: customUpgradeModal.remark || '', combo_type: 'single', parent_record_id: null,
    type: 'custom', sort_order: targetUpgrades.length // 默认插到最后
  };

  if (isPanelMode) {
    updateActivePanel('upgrades', [...targetUpgrades, newItem]);
  } else {
    updateActiveCabinet('upgrades', [...targetUpgrades, newItem]);
  }
  setCustomUpgradeModal({ isOpen: false, name: '', price: '', qty: 1, unit: '项', remark: '' });
  toast.success("临时增项已添加");
};

  const renderCustomUpgradeModal = () => {
    if (!customUpgradeModal.isOpen) return null;
    return (
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-6">
        <div className="bg-white rounded-3xl w-full max-w-md p-6 shadow-2xl flex flex-col">
          <h2 className="text-xl font-black mb-4">➕ 新增临时增项 <span className="text-xs text-gray-400 font-normal ml-2">仅限本订单有效</span></h2>
          <div className="space-y-4">
            <div><label className="block text-xs font-bold text-gray-500 mb-1">项目名称</label><input required placeholder="输入名称" value={customUpgradeModal.name} onChange={e=>setCustomUpgradeModal({...customUpgradeModal, name: e.target.value})} className="w-full border-2 p-3 rounded-xl font-bold bg-gray-50 focus:bg-white" /></div>
            <div className="grid grid-cols-2 gap-4">
              <div><label className="block text-xs font-bold text-gray-500 mb-1">单价 (元)</label><input type="number" placeholder="0" value={customUpgradeModal.price} onChange={e=>setCustomUpgradeModal({...customUpgradeModal, price: e.target.value})} className="w-full border-2 p-3 rounded-xl font-black text-rose-600 bg-gray-50 focus:bg-white" /></div>
              <div><label className="block text-xs font-bold text-gray-500 mb-1">数量</label><input type="number" placeholder="1" value={customUpgradeModal.qty} onChange={e=>setCustomUpgradeModal({...customUpgradeModal, qty: e.target.value})} className="w-full border-2 p-3 rounded-xl font-black bg-gray-50 focus:bg-white" /></div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div><label className="block text-xs font-bold text-gray-500 mb-1">单位</label><input placeholder="如: 项/米/个" value={customUpgradeModal.unit} onChange={e=>setCustomUpgradeModal({...customUpgradeModal, unit: e.target.value})} className="w-full border-2 p-3 rounded-xl font-bold bg-gray-50 focus:bg-white" /></div>
              <div><label className="block text-xs font-bold text-gray-500 mb-1">备注说明</label><input placeholder="选填" value={customUpgradeModal.remark} onChange={e=>setCustomUpgradeModal({...customUpgradeModal, remark: e.target.value})} className="w-full border-2 p-3 rounded-xl font-bold bg-gray-50 focus:bg-white" /></div>
            </div>
          </div>
          <div className="flex justify-end gap-3 mt-6">
            <button onClick={() => setCustomUpgradeModal({...customUpgradeModal, isOpen: false})} className="bg-gray-100 text-gray-600 px-6 py-3 rounded-xl font-bold">取消</button>
            <button onClick={handleConfirmAddCustom} className="flex-1 bg-black text-white px-6 py-3 rounded-xl font-bold shadow-lg">确认添加</button>
          </div>
        </div>
      </div>
    );
  };
  
  const generateQuoteNo = () => {
    const date = new Date();
    const yy = String(date.getFullYear()).slice(2);
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let randomStr = '';
    for(let i=0; i<4; i++) randomStr += chars.charAt(Math.floor(Math.random() * chars.length));
    return `NYGN${yy}${mm}${dd}${randomStr}`;
  };

  const isValidPhone = (phone) => {
    return /^1[3-9]\d{9}$/.test(phone);
  };

  const fetchDictionaries = async () => {
    setIsLoading(true);
    try {
    const [resCab, resDoor, resUpg, resRule, resSubUpg, resCountertop] = await Promise.all([
        // 【新增：统增加 sort_order 排序优先级】
        supabase.from('materials_cabinet').select('*').order('sort_order', { ascending: true }).order('name'),
        supabase.from('materials_door').select('*').order('sort_order', { ascending: true }).order('name'),
        supabase.from('upgrade_items').select('*').order('sort_order').order('name'),
        supabase.from('pricing_rules').select('*').limit(1),
        supabase.from('upgrade_sub_items').select('*').order('created_at'),
        supabase.from('countertop_items').select('*').order('sort_order', { ascending: true }).order('created_at')
      ]);
      if (resCab.data) setCabinets(resCab.data);
      if (resDoor.data) setDoors(resDoor.data);
      if (resUpg.data) setUpgrades(resUpg.data);
      if (resRule.data && resRule.data.length > 0) setRules(resRule.data[0]);
      if (resSubUpg.data) setSubUpgrades(resSubUpg.data);
      if (resCountertop.data) setCountertopItems(resCountertop.data); // 【新增】
    } catch (err) {
      showToast('数据字典加载失败', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  // --- Phase 2 新增：获取历史报价列表 ---
  const fetchHistoryList = async () => {
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from('quotes')
        .select('*')
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      setHistoryList(data || []);
    } catch (err) {
      showToast('历史列表加载失败', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  // ==========================================
  // 【新增】：全局统一的拖拽排序引擎 (支持所有基础库复用)
  // ==========================================
  const handleSharedDragStart = (e, index) => {
    e.dataTransfer.setData('dragIndex', index);
    e.currentTarget.style.opacity = '0.4'; // 拖动时的半透明视觉反馈
  };

  const handleSharedDragEnd = (e) => {
    e.currentTarget.style.opacity = '1';
  };

  const handleSharedDrop = async (list, setList, tableName, e, dropIndex) => {
    e.preventDefault();
    e.currentTarget.style.opacity = '1';
    
    const dragIndex = Number(e.dataTransfer.getData('dragIndex'));
    if (dragIndex === dropIndex || isNaN(dragIndex)) return;

    // 1. 本地数组重排
    const newList = [...list];
    const [movedItem] = newList.splice(dragIndex, 1);
    newList.splice(dropIndex, 0, movedItem);

    // 2. 重新赋予排序权重
    const updatedList = newList.map((item, idx) => ({
      ...item,
      sort_order: idx
    }));

    // 3. 立即响应 UI
    setList(updatedList);

    // 4. 静默同步至数据库
    try {
      const updates = updatedList.map(item => ({ id: item.id, sort_order: item.sort_order }));
      for (const item of updates) {
        await supabase.from(tableName).update({ sort_order: item.sort_order }).eq('id', item.id);
      }
      toast.success('排序已同步保存');
    } catch (error) {
      toast.error('排序保存至云端失败');
    }
  };
  

  // 【修复】：客户签字持久化保存
  const handleConfirmSignature = async (base64Image) => {
    setIsLoading(true);
    try {
      const now = new Date().toISOString();
      await supabase.from('quotes').update({ 
        customer_signature: base64Image, is_signed: true, signed_at: now, status: '已确认签字',
        terms_locked: true // 【新增】：签字同时锁定条款
      }).eq('id', previewData.quote.id);
      
      setPreviewData(prev => ({ 
        ...prev, 
        quote: { ...prev.quote, customer_signature: base64Image, is_signed: true, signed_at: now, status: '已确认签字' } 
      }));
      showToast('✅ 报价单已成功签署并永久固化！', 'success');
    } catch (err) {
      showToast('签字提交失败，请重试', 'error');
    } finally { setIsLoading(false); }
  };

  // 【新增】：监听弹窗打开并绘制二维码
  useEffect(() => {
    if (shareModal.isOpen && shareModal.url) {
      const canvas = document.getElementById('share-qr-canvas');
      if (canvas) QRCode.toCanvas(canvas, shareModal.url, { width: 200, margin: 1 });
    }
  }, [shareModal.isOpen, shareModal.url]);
  
  useEffect(() => {
    if (currentView === 'admin' || currentView === 'sales' || currentView === 'sales-history') {
      fetchDictionaries();
    }
    if (currentView === 'sales-history') {
      fetchHistoryList();
    }
  }, [currentView]);

  const handleAdminLogin = async (e) => {
    e.preventDefault(); setIsLoading(true);
    try {
      const { data: empCheck, error: empError } = await supabase.from('employees').select('id').limit(1);
      if (empError && empError.code !== '42P01') throw empError;
      if (!empCheck || empCheck.length === 0) {
        if (adminLoginForm.username === 'admin' && adminLoginForm.password === 'admin123') {
          await supabase.from('employees').insert([{ username: 'admin', password: 'admin123', name: '超级管理员', role: 'admin' }]);
        }
      }
      const { data, error } = await supabase.from('employees').select('*').eq('username', adminLoginForm.username).eq('password', adminLoginForm.password).single();
      if (error || !data) throw new Error('账号或密码错误');
      if (!data.status) throw new Error('账号已被停用');
      setCurrentUser(data); setCurrentView('admin'); fetchDictionaries();
    } catch (error) { showToast(error.message, 'error'); } finally { setIsLoading(false); }
  };

  // === 新增：修改密码处理逻辑 ===
  const handleChangePassword = async (e) => {
    e.preventDefault();
    const { oldPassword, newPassword, confirmPassword } = passwordForm;

    // 1. 基础校验
    if (!oldPassword || !newPassword || !confirmPassword) {
      toast.error('请填写完整');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('两次新密码不一致');
      return;
    }
    // 2. 校验原密码 (基于当前登录用户的内存状态)
    if (oldPassword !== currentUser.password) {
      toast.error('当前密码不正确');
      return;
    }

    setIsLoading(true);
    try {
      // 3. 同步至 Supabase
      const { error } = await supabase
        .from('employees')
        .update({ password: newPassword })
        .eq('id', currentUser.id);

      if (error) throw error;

      toast.success('密码修改成功');
      
      // 4. 清空输入框并同步更新内存中的用户信息
      setPasswordForm({ oldPassword: '', newPassword: '', confirmPassword: '' });
      setCurrentUser({ ...currentUser, password: newPassword });
    } catch (err) {
      toast.error('修改失败: ' + err.message);
    } finally {
      setIsLoading(false);
    }
  };
  
  const triggerDelete = (table, id, name) => {
    if (currentUser?.role !== 'admin') {
      showToast('权限不足：仅超级管理员可执行物理删除', 'error'); return;
    }
    setDeleteConfirm({ show: true, table, id, name });
  };

  const executeDelete = async () => {
    const { table, id } = deleteConfirm;
    try {
      setIsLoading(true);
      let checkTable = ''; let checkColumn = '';
      if (table === 'materials_cabinet') { checkTable = 'quote_cabinets'; checkColumn = 'cabinet_mat_id'; }
      else if (table === 'materials_door') { checkTable = 'quote_cabinets'; checkColumn = 'door_mat_id'; }
      else if (table === 'upgrade_items') { checkTable = 'quote_upgrades'; checkColumn = 'upgrade_item_id'; }
      else if (table === 'countertop_items') { checkTable = ''; checkColumn = ''; }

      if (checkTable && checkColumn) {
        const { data: refData, error: refError } = await supabase.from(checkTable).select('id').eq(checkColumn, id).limit(1);
        if (refError && refError.code !== '42P01') throw refError;
        if (refData && refData.length > 0) {
          throw new Error('此数据已被历史报价冻结关联，禁止物理删除！请使用“停用”功能。');
        }
      }
      const { error } = await supabase.from(table).delete().eq('id', id);
      if (error) throw error;
      showToast('✅ 物理删除成功');
      setDeleteConfirm({ show: false, table: '', id: null, name: '' });
      fetchDictionaries(); 
    } catch (err) {
      showToast('删除中止: ' + err.message, 'error');
      setDeleteConfirm({ show: false, table: '', id: null, name: '' });
    } finally { setIsLoading(false); }
  };

  const handleSaveCabinet = async (e) => {
    e.preventDefault();
    try {
      const payload = { 
        name: cabinetForm.name, 
        material_type: cabinetForm.material_type || 'panel', // 补充新字段
        base_price: parseFloat(cabinetForm.base_price), 
        shallow_price: parseFloat(cabinetForm.shallow_price), 
        no_door_factor: parseFloat(cabinetForm.no_door_factor) 
      };
      if (editId) { await supabase.from('materials_cabinet').update(payload).eq('id', editId); showToast('修改成功'); } 
      else { await supabase.from('materials_cabinet').insert([payload]); showToast('新增成功'); }
      setCabinetForm({ name: '', material_type: 'panel', base_price: '', shallow_price: '', no_door_factor: '' }); setEditId(null); fetchDictionaries();
    } catch (err) { showToast('保存失败', 'error'); }
  };

  const handleSaveDoor = async (e) => {
    e.preventDefault();
    try {
      const payload = { name: doorForm.name, door_type: doorForm.door_type, surface_finish: doorForm.surface_finish, base_price: parseFloat(doorForm.base_price) || 0 };
      if (editId) { await supabase.from('materials_door').update(payload).eq('id', editId); showToast('修改成功'); } 
      else { await supabase.from('materials_door').insert([payload]); showToast('新增成功'); }
      setDoorForm({ name: '', door_type: '双饰面', surface_finish: '', base_price: '' }); setEditId(null); fetchDictionaries();
    } catch (err) { showToast('保存失败', 'error'); }
  };

  const handleSaveUpgrade = async (e) => {
    e.preventDefault();
    try {
      const payload = { 
        name: upgradeForm.name, upgrade_category: upgradeForm.upgrade_category, 
        calculation_type: upgradeForm.calculation_type, upgrade_effect_type: upgradeForm.upgrade_effect_type,
        replace_calculation_mode: upgradeForm.upgrade_effect_type === 'replace' ? upgradeForm.replace_calculation_mode : null,
        unit: upgradeForm.unit, unit_price: parseFloat(upgradeForm.unit_price) || 0, 
        sort_order: parseInt(upgradeForm.sort_order) || 0, status: upgradeForm.status,
        description: upgradeForm.description, is_standard_item: upgradeForm.is_standard_item, 
        allow_manual_edit: upgradeForm.allow_manual_edit,
        combo_type: upgradeForm.combo_type, upgrade_material: upgradeForm.upgrade_material,
        upgrade_style: upgradeForm.upgrade_style, upgrade_specification: upgradeForm.upgrade_specification,
        minimum_quantity: parseFloat(upgradeForm.minimum_quantity) || 0, combo_children: upgradeForm.combo_children
      };
      if (editId) { await supabase.from('upgrade_items').update(payload).eq('id', editId); showToast('修改成功'); } 
      else { await supabase.from('upgrade_items').insert([payload]); showToast('新增成功'); }
      setUpgradeForm({ name: '', upgrade_category: '门板升级', calculation_type: '按面积㎡', upgrade_effect_type: 'add_cost', replace_calculation_mode: 'full_price', unit: '㎡', unit_price: '', sort_order: 0, status: true, description: '', image_url: '', is_standard_item: false, allow_manual_edit: true, combo_type: 'single', upgrade_material: '', upgrade_style: '', upgrade_specification: '', minimum_quantity: 0, combo_children: [] });
      setEditId(null); fetchDictionaries();
    } catch (err) { showToast('保存失败', 'error'); }
  };

  const handleSaveRules = async (e) => {
    e.preventDefault();
    try {
      if (rules.id) { await supabase.from('pricing_rules').update(rules).eq('id', rules.id); showToast('规则更新成功！'); fetchDictionaries(); }
    } catch (err) { showToast('保存失败', 'error'); }
  };

  const handleSaveCountertop = async (e) => {
    e.preventDefault();
    try {
      const payload = { ...countertopForm, unit_price: parseFloat(countertopForm.unit_price) || 0 };
      if (editId) { 
        await supabase.from('countertop_items').update(payload).eq('id', editId); 
        showToast('修改台面成功'); 
      } else { 
        await supabase.from('countertop_items').insert([payload]); 
        showToast('新增台面成功'); 
      }
      setCountertopForm({ name: '', material_type: '石英石', unit: 'm', unit_price: '', brand: '', thickness: '', description: '' });
      setEditId(null);
      fetchDictionaries();
    } catch (err) { showToast('保存失败', 'error'); }
  };
  
  const handleToggleUpgradeStatus = async (item) => {
    try {
      await supabase.from('upgrade_items').update({ status: !item.status }).eq('id', item.id);
      showToast(item.status ? '已停用' : '已重新上架'); fetchDictionaries();
    } catch (err) { showToast('操作失败', 'error'); }
  };

  const enterSalesWorkspace = () => {
    setQuoteInfo({ 
      quoteNo: generateQuoteNo(), customerName: '', customerPhone: '', deliveryAddress: '', status: '编辑中',
      terms_content: rules.terms_template || DEFAULT_TERMS, discountFinalPrice: '', surcharges: [] // 重置
    });
    const initCabId = 'cab-' + Date.now();
    setQuoteCabinets([{ 
      id: initCabId, space: '主卧', cabinetType: '衣柜', width: '', height: '', depth: '',
      cabinet_mat_id: '', snap_cabinet_brand: '', snap_cabinet_color: '', cabinet_thickness: '18', cabinet_material_remark: '', snap_back_panel_spec: '9mm标准', cabinet_unit_adjustment: '', door_material_remark: '',
      door_mat_id: '', snap_door_brand: '', snap_door_color: '', snap_door_surface_finish: '', door_unit_adjustment: '', door_material_remark: '', upgrades: [], material_type: 'panel',
      // 【修复 3】：防止 fallback 覆盖
      countertop: { ...DEFAULT_COUNTERTOP }
    }]);
    setActiveCabinetId(initCabId);
    setSalesOrigin('home'); 
    setQuotePanels([]);
    setActivePanelId(null);
    setActiveMode('cabinet');
    setCurrentView('sales');
  };
  
  // 【修复】：删除防呆拦截 (强提示)
  const handleDeleteQuote = async (quoteId) => {
    const quote = historyList.find(q => q.id === quoteId);
    const warningMsg = quote?.is_signed 
      ? "⚠️ 此报价已被客户确认（含签字与最终结算价）！\n确定要强行删除吗？删除后无法恢复！" 
      : "确定删除该报价草稿？删除后无法恢复";
    
    if (!window.confirm(warningMsg)) return;
    setIsLoading(true);
    try {
      const { data: cabs } = await supabase.from('quote_cabinets').select('id').eq('quote_id', quoteId);
      if (cabs && cabs.length > 0) {
        const cabIds = cabs.map(c => c.id);
        await supabase.from('quote_upgrades').delete().in('cabinet_id', cabIds);
      }
      await supabase.from('quote_cabinets').delete().eq('quote_id', quoteId);
      await supabase.from('quotes').delete().eq('id', quoteId);
      showToast('记录已彻底删除');
      fetchHistoryList();
    } catch (err) { showToast('删除失败: ' + err.message, 'error'); } finally { setIsLoading(false); }
  };
  // ==========================================
  // 【新增】：拉取数据并进入只读预览模式
  // ==========================================
  const handlePreviewQuote = async (quote) => {
    setIsLoading(true);
    try {
      const { data: cabData, error: cabErr } = await supabase.from('quote_cabinets').select('*').eq('quote_id', quote.id);
      if (cabErr) throw cabErr;

      let upgData = [];
      if (cabData && cabData.length > 0) {
        const cabIds = cabData.map(c => c.id);
        const { data: uData, error: upgErr } = await supabase.from('quote_upgrades').select('*').in('cabinet_id', cabIds);
        if (upgErr) throw upgErr;
        upgData = uData || [];
      }

      // 【核心修复 3】
      const sortedCabs = (cabData || []).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
      setPreviewData({ quote, cabinets: sortedCabs, upgrades: upgData });
      setCurrentView('quote-preview');
    } catch (err) {
      showToast('读取预览数据失败: ' + err.message, 'error');
    } finally {
      setIsLoading(false);
    }
  };

// ==========================================
  // 【V4.03 新增】：直连本地的高精度 PDF 生成引擎 (防截断修复)
  // ==========================================
  const generatePDF = (element, filename) => {
    // 【核心修复】：临时强行锁死元素的桌面级宽度，防止 html2canvas 截取时被当前窗口尺寸截断
    const originalWidth = element.style.width;
    const originalMaxWidth = element.style.maxWidth;
    element.style.width = '1024px';
    element.style.maxWidth = '1024px';

    const opt = {
      margin:       [15, 0, 15, 0], // 上下留白 15mm，左右0 (因为内容区自带 px-16 的内边距)
      filename:     filename,
      image:        { type: 'jpeg', quality: 1 },
      html2canvas:  { scale: 2, useCORS: true, scrollY: 0 }, 
      jsPDF:        { unit: 'mm', format: 'a4', orientation: 'portrait' }
    };
    
    window.html2pdf().set(opt).from(element).save().then(() => {
      // 渲染完毕后，瞬间恢复原有响应式样式
      element.style.width = originalWidth;
      element.style.maxWidth = originalMaxWidth;
      setIsLoading(false);
      showToast('✅ PDF 报价单已成功下载到本地！');
    }).catch(err => {
      element.style.width = originalWidth;
      element.style.maxWidth = originalMaxWidth;
      setIsLoading(false);
      showToast('PDF生成失败，请尝试使用旁边的【打印】功能', 'error');
    });
  };
  
// ==========================================
  // 【V4.06 最终修复】：直连本地的高精度 PDF 生成引擎 (拦截 jsPDF 注入真实页脚)
  // ==========================================
  const handleDownloadPDF = () => {
    setIsLoading(true);
    toast.success('正在为您渲染并下载 PDF 文件，请稍候...');
    
    const element = document.getElementById('quote-document-container');
    const quoteNo = previewData?.quote?.quote_no || 'Document';
    const filename = `NOEY_Quotation_${quoteNo}.pdf`;

    const generatePDF = () => {
      const originalMaxWidth = element.style.maxWidth;
      const originalWidth = element.style.width;

      // 强行缩小到 A4 纸的标准物理像素宽度，防截断
      element.style.maxWidth = '800px';
      element.style.width = '800px';

      const opt = {
        margin:       [10, 0, 15, 0], // 👈 关键：底部强制留白 25mm，确保内容在此区域上方截断
        filename:     filename,
        image:        { type: 'jpeg', quality: 1 },
        html2canvas:  { scale: 2, useCORS: true }, 
        jsPDF:        { unit: 'mm', format: 'a4', orientation: 'portrait' } 
      };
      
      // 【核心修复第二步：在绝对安全区内绘制页脚】
      window.html2pdf().set(opt).from(element).toPdf().get('pdf').then(function (pdf) {
        
        const totalPages = pdf.internal.getNumberOfPages();
        
        for (let i = 1; i <= totalPages; i++) {
          pdf.setPage(i);
          
          const pageWidth = pdf.internal.pageSize.getWidth();
          const pageHeight = pdf.internal.pageSize.getHeight();

          // ====== ① 分割线 ======
          pdf.setDrawColor(230); // 极浅灰
          pdf.setLineWidth(0.3);
          pdf.line(
            pageWidth * 0.2, 
            pageHeight - 10, // 固定在距底部 20mm 处
            pageWidth * 0.8, 
            pageHeight - 10
          );

          // ====== ② 页脚文字 ======
          pdf.setFontSize(9);
          pdf.setTextColor(160);
          
          const footerText = `${quoteNo}   |   OUR PROMISE YOUR SATISFACTION   |   ${i} / ${totalPages}`;
          
          pdf.text(
            footerText, 
            pageWidth / 2, 
            pageHeight - 5, // 固定在距底部 12mm 处
            { align: 'center' }
          );
        }
        
      }).save().then(() => {
        // 瞬间恢复成原来的大尺寸
        element.style.maxWidth = originalMaxWidth;
        element.style.width = originalWidth;
        setIsLoading(false);
        toast.success('✅ PDF 报价单已成功下载！');
      }).catch(err => {
        element.style.maxWidth = originalMaxWidth;
        element.style.width = originalWidth;
        setIsLoading(false);
        toast.error('PDF生成失败');
      });
    };

    if (!window.html2pdf) {
      const script = document.createElement('script');
      script.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
      script.onload = generatePDF;
      document.body.appendChild(script);
    } else {
      generatePDF();
    }
  };
  
    // 【修复】：历史报价重组引擎 (增加防篡改拦截与折扣价)
  const handleLoadQuoteForEditing = async (quote) => {
    // ⚠️ 防篡改拦截：强提示包含结算价
    if (quote.is_signed || quote.terms_locked) {
      if (!window.confirm("⚠️ 此报价已被客户确认（含最终结算价），是否继续编辑？\n继续编辑将清除客户签名并解除锁定。")) return;
      await supabase.from('quotes').update({ is_signed: false, customer_signature: null, signed_at: null, terms_locked: false, status: '已保存草稿' }).eq('id', quote.id);
      quote.is_signed = false;
      quote.customer_signature = null;
      quote.terms_locked = false;
      quote.status = '已保存草稿';
    }
    
    setIsLoading(true);
    try {
      // 1. 还原主单信息 (加入 discountFinalPrice 映射)
      setQuoteInfo({
        quoteNo: quote.quote_no, customerName: quote.customer_name || '',
        customerPhone: quote.customer_phone || '', deliveryAddress: quote.delivery_address || '', status: quote.status || '编辑中',
        terms_content: quote.terms_content || rules.terms_template || DEFAULT_TERMS,
        discountFinalPrice: quote.discount_final_price || '', // 【回显】：历史成交价
        surcharges: quote.surcharges || [] // 【回显】：读取订单附加费用
      });

      const { data: cabData, error: cabErr } = await supabase.from('quote_cabinets').select('*').eq('quote_id', quote.id);
      if (cabErr) throw cabErr;

      let upgData = [];
      if (cabData && cabData.length > 0) {
        const cabinetIds = cabData.map(cab => cab.id);
        const { data: uData, error: upgErr } = await supabase.from('quote_upgrades').select('*').in('cabinet_id', cabinetIds);
        if (upgErr) throw upgErr;
        upgData = uData || [];
      }

      if (cabData && cabData.length > 0) {
        // 【核心修复 3：自动按 sort_order 排序，并兼容旧数据】
        cabData.sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
        cabData.forEach((item, index) => {
          if (item.sort_order == null) item.sort_order = index + 1;
        });
        const reconstructedCabinets = cabData.map(dbCab => {
          let space = '未知空间'; let cabinetType = '未知柜体';
          if (dbCab.name) {
            if (dbCab.name.includes('｜')) {
              const parts = dbCab.name.split('｜');
              space = parts[0] || space; cabinetType = parts[1] || cabinetType;
            } else space = dbCab.name;
          }

          const cabUpgrades = upgData.filter(u => u.cabinet_id === dbCab.id)
            .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0)) // 【核心修复】：必须先按人工排序顺序流转
            .map(dbUpg => {
              const dictItem = dbUpg.upgrade_item_id ? upgrades.find(u => u.id === dbUpg.upgrade_item_id) : null;
              return {
                id: dbUpg.id || ('upg-copy-' + Date.now() + Math.random()), 
                item_id: dbUpg.upgrade_item_id || null,
                name: dbUpg.snap_upgrade_name || (dictItem ? dictItem.name : '临时工艺'),
                category: dbUpg.is_custom ? '临时项' : (dictItem?.upgrade_category || '未知分类'),
                unit: dbUpg.unit || (dictItem?.unit || '项'),
                snap_original_unit_price: dbUpg.snap_original_unit_price || 0, 
                unit_price_adjustment: dbUpg.unit_price_adjustment || 0,
                calculation_type: dbUpg.is_custom ? '按数量' : (dictItem?.calculation_type || '按面积㎡'),
                upgrade_effect_type: dbUpg.snap_upgrade_effect_type || 'add_cost',
                replace_calculation_mode: dictItem?.replace_calculation_mode || null,
                input_quantity: dbUpg.input_quantity || 0, minimum_quantity: dictItem?.minimum_quantity || 0,
                manual_door_area: dbUpg.manual_door_area || '', remark: dbUpg.remark || '', 
                combo_type: dictItem?.combo_type || 'single', parent_record_id: dbUpg.parent_record_id || null,
                type: dbUpg.is_custom ? 'custom' : 'standard',
                sort_order: dbUpg.sort_order || 0
              };
          });
         // 【修复】：countertop 数据标准化与兜底
          const rawCountertop = dbCab.countertop;
          let normalizedCountertop;
         if (rawCountertop && typeof rawCountertop === 'object') {
            normalizedCountertop = {
              enabled: rawCountertop.enabled ?? true,
              material: rawCountertop.material || rawCountertop.type || '',
              type: rawCountertop.type || rawCountertop.material || '',
              model: rawCountertop.model || '', 
              brand: rawCountertop.brand || '',
              thickness: rawCountertop.thickness || '',
              calculationType: rawCountertop.calculationType || '',
              quantity: rawCountertop.quantity || 0,
              unit: rawCountertop.unit || 'm',
              unitPrice: rawCountertop.unitPrice ?? rawCountertop.unit_price ?? 0,
              unit_price: rawCountertop.unit_price ?? rawCountertop.unitPrice ?? 0,
              adjustment: rawCountertop.adjustment || 0,
              remark: rawCountertop.remark || '',
              specialItems: rawCountertop.specialItems || [], // 【新增】
              subtotal: rawCountertop.subtotal || 0
            };
          } else {
            normalizedCountertop = { ...DEFAULT_COUNTERTOP };
          }
          console.log('DB countertop:', dbCab.countertop);
          console.log('Normalized countertop:', normalizedCountertop);

          return {
            id: dbCab.id, space: space, cabinetType: cabinetType,
            width: dbCab.width || '', height: dbCab.height || '', depth: dbCab.depth || '',
            cabinet_mat_id: dbCab.cabinet_mat_id || '', door_mat_id: dbCab.door_mat_id || '',
            snap_cabinet_brand: dbCab.snap_cabinet_brand || '', snap_cabinet_color: dbCab.snap_cabinet_color || '',
            cabinet_thickness: dbCab.cabinet_thickness || '18', cabinet_material_remark: dbCab.cabinet_material_remark || '',
            snap_back_panel_spec: dbCab.snap_back_panel_spec || '9mm标准', cabinet_unit_adjustment: dbCab.cabinet_unit_adjustment || '',
            snap_door_brand: dbCab.snap_door_brand || '', snap_door_color: dbCab.snap_door_color || '',
            door_unit_adjustment: dbCab.door_unit_adjustment || '', door_material_remark: dbCab.door_material_remark || '',
            snap_door_surface_finish: dbCab.snap_door_surface_finish || '', upgrades: cabUpgrades,
            material_type: cabinets.find(m => m.id === dbCab.cabinet_mat_id)?.material_type || 'panel',
           // 【修复 1】：安全回填防覆盖
            countertop: {
              ...DEFAULT_COUNTERTOP,
              ...(dbCab.countertop || {})
            }
          };
        });
        const rawPanels = Array.isArray(quote.custom_panels) ? quote.custom_panels : [];
         const loadedPanels = rawPanels
           .map((p, idx) => ({
             ...p,
             sort_order: p.sort_order ?? (idx + 1),
             upgrades: Array.isArray(p.upgrades) ? [...p.upgrades].sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0)) : []
           }))
           .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
      
         setQuoteCabinets(reconstructedCabinets);
         setActiveCabinetId(reconstructedCabinets[0].id);
         setQuotePanels(loadedPanels);
         setActivePanelId(loadedPanels.length > 0 ? loadedPanels[0].id : null);
         setActiveMode('cabinet');
       } else {
         const rawPanels = Array.isArray(quote.custom_panels) ? quote.custom_panels : [];
         const loadedPanels = rawPanels
           .map((p, idx) => ({
             ...p,
             sort_order: p.sort_order ?? (idx + 1),
             upgrades: Array.isArray(p.upgrades) ? [...p.upgrades].sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0)) : []
           }))
           .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
      
         if (loadedPanels.length > 0) {
           // 纯定制板件订单：不生成多余柜体，直接进入板件编辑模式
           setQuoteCabinets([]);
           setActiveCabinetId(null);
           setQuotePanels(loadedPanels);
           setActivePanelId(loadedPanels[0].id);
           setActiveMode('panel');
         } else {
           const fallbackId = 'cab-fallback-' + Date.now();
           setQuoteCabinets([{ 
             id: fallbackId, space: '主卧', cabinetType: '衣柜', width: '', height: '', depth: '',
             cabinet_mat_id: '', snap_cabinet_brand: '', snap_cabinet_color: '', cabinet_thickness: '18', cabinet_material_remark: '', snap_back_panel_spec: '9mm标准', cabinet_unit_adjustment: '', door_material_remark: '',
             door_mat_id: '', snap_door_brand: '', snap_door_color: '', door_unit_adjustment: '', upgrades: [], material_type: 'panel',
             countertop: { ...DEFAULT_COUNTERTOP }
           }]);
           setActiveCabinetId(fallbackId);
           setQuotePanels([]);
           setActivePanelId(null);
           setActiveMode('cabinet');
         }
       }
       setSalesOrigin('sales-history');
      setCurrentView('sales');
      showToast('草稿已成功恢复！');
    } catch (err) {
      showToast('读取草稿失败: ' + err.message, 'error');
    } finally { setIsLoading(false); }
  };

  // ==========================================
  // 【新增】：报价单深拷贝复制逻辑
  // ==========================================
  const handleDuplicateQuote = async (quote) => {
    setIsLoading(true);
    try {
      // 1. 深度拉取原报价的完整配置数据 (柜体、台面、工艺)
      const { data: cabData, error: cabErr } = await supabase.from('quote_cabinets').select('*').eq('quote_id', quote.id);
      if (cabErr) throw cabErr;

      let upgData = [];
      if (cabData && cabData.length > 0) {
        const cabinetIds = cabData.map(cab => cab.id);
        const { data: uData, error: upgErr } = await supabase.from('quote_upgrades').select('*').in('cabinet_id', cabinetIds);
        if (upgErr) throw upgErr;
        upgData = uData || [];
      }

      // 2. 在内存中重建并深拷贝数据，洗掉所有旧关联
      let reconstructedCabinets = [];
      if (cabData && cabData.length > 0) {
        // 【核心】：按原排序还原
        cabData.sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
        
        reconstructedCabinets = cabData.map((dbCab, index) => {
          let space = '未知空间'; let cabinetType = '未知柜体';
          if (dbCab.name) {
            if (dbCab.name.includes('｜')) {
              const parts = dbCab.name.split('｜');
              space = parts[0] || space; cabinetType = parts[1] || cabinetType;
            } else space = dbCab.name;
          }

          const cabUpgrades = upgData.filter(u => u.cabinet_id === dbCab.id)
            .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0)) // 【核心修复】：必须先按人工排序顺序流转
            .map(dbUpg => {
              const dictItem = dbUpg.upgrade_item_id ? upgrades.find(u => u.id === dbUpg.upgrade_item_id) : null;
              return {
                id: dbUpg.id || ('upg-copy-' + Date.now() + Math.random()), 
                item_id: dbUpg.upgrade_item_id || null,
                name: dbUpg.snap_upgrade_name || (dictItem ? dictItem.name : '临时工艺'),
                category: dbUpg.is_custom ? '临时项' : (dictItem?.upgrade_category || '未知分类'),
                unit: dbUpg.unit || (dictItem?.unit || '项'),
                snap_original_unit_price: dbUpg.snap_original_unit_price || 0, 
                unit_price_adjustment: dbUpg.unit_price_adjustment || 0,
                calculation_type: dbUpg.is_custom ? '按数量' : (dictItem?.calculation_type || '按面积㎡'),
                upgrade_effect_type: dbUpg.snap_upgrade_effect_type || 'add_cost',
                replace_calculation_mode: dictItem?.replace_calculation_mode || null,
                input_quantity: dbUpg.input_quantity || 0, minimum_quantity: dictItem?.minimum_quantity || 0,
                manual_door_area: dbUpg.manual_door_area || '', remark: dbUpg.remark || '', 
                combo_type: dictItem?.combo_type || 'single', parent_record_id: dbUpg.parent_record_id || null,
                type: dbUpg.is_custom ? 'custom' : 'standard',
                sort_order: dbUpg.sort_order || 0
              };
          });
          
          const rawCountertop = dbCab.countertop;
          let normalizedCountertop = rawCountertop && typeof rawCountertop === 'object' ? JSON.parse(JSON.stringify(rawCountertop)) : { ...DEFAULT_COUNTERTOP };

          return {
            id: 'cab-copy-' + Date.now() + Math.random(), // 赋予全新前端脱机ID
            sort_order: index + 1,
            space: space, cabinetType: cabinetType,
            width: dbCab.width || '', height: dbCab.height || '', depth: dbCab.depth || '',
            cabinet_mat_id: dbCab.cabinet_mat_id || '', door_mat_id: dbCab.door_mat_id || '',
            snap_cabinet_brand: dbCab.snap_cabinet_brand || '', snap_cabinet_color: dbCab.snap_cabinet_color || '',
            cabinet_thickness: dbCab.cabinet_thickness || '18', cabinet_material_remark: dbCab.cabinet_material_remark || '',
            snap_back_panel_spec: dbCab.snap_back_panel_spec || '9mm标准', cabinet_unit_adjustment: dbCab.cabinet_unit_adjustment || '',
            snap_door_brand: dbCab.snap_door_brand || '', snap_door_color: dbCab.snap_door_color || '',
            door_unit_adjustment: dbCab.door_unit_adjustment || '', door_material_remark: dbCab.door_material_remark || '',
            snap_door_surface_finish: dbCab.snap_door_surface_finish || '', upgrades: cabUpgrades,
            material_type: cabinets.find(m => m.id === dbCab.cabinet_mat_id)?.material_type || 'panel',
            countertop: normalizedCountertop
          };
        });
        }
  
     // 【阶段八新增】：深拷贝定制板件及内部工艺，赋予全新独立 ID
     const rawCopyPanels = Array.isArray(quote.custom_panels) ? JSON.parse(JSON.stringify(quote.custom_panels)) : [];
     const copiedPanels = rawCopyPanels
       .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
       .map((p, idx) => ({
         ...p,
         id: 'panel-copy-' + Date.now() + '-' + idx + '-' + Math.floor(Math.random() * 1000),
         sort_order: idx + 1,
         upgrades: (p.upgrades || []).map((u, uIdx) => ({
           ...u,
           id: 'pupg-copy-' + Date.now() + '-' + idx + '-' + uIdx + '-' + Math.floor(Math.random() * 1000),
           sort_order: uIdx
         }))
       }));
  
     // 3. 将新草稿推入工作台
     if (reconstructedCabinets.length > 0) {
       setQuoteCabinets(reconstructedCabinets);
       setActiveCabinetId(reconstructedCabinets[0].id);
       setQuotePanels(copiedPanels);
       setActivePanelId(copiedPanels.length > 0 ? copiedPanels[0].id : null);
       setActiveMode('cabinet');
     } else if (copiedPanels.length > 0) {
       // 原单为纯定制板件订单
       setQuoteCabinets([]);
       setActiveCabinetId(null);
       setQuotePanels(copiedPanels);
       setActivePanelId(copiedPanels[0].id);
       setActiveMode('panel');
     } else {
       const fallbackCabId = 'cab-copy-fallback-' + Date.now();
       setQuoteCabinets([{ 
         id: fallbackCabId, sort_order: 1, space: '主卧', cabinetType: '衣柜', width: '', height: '', depth: '',
         cabinet_mat_id: '', snap_cabinet_brand: '', snap_cabinet_color: '', cabinet_thickness: '18', cabinet_material_remark: '', snap_back_panel_spec: '9mm标准', cabinet_unit_adjustment: '', door_material_remark: '',
         door_mat_id: '', snap_door_brand: '', snap_door_color: '', door_unit_adjustment: '', upgrades: [], material_type: 'panel',
         countertop: { ...DEFAULT_COUNTERTOP }
       }]);
       setActiveCabinetId(fallbackCabId);
       setQuotePanels([]);
       setActivePanelId(null);
       setActiveMode('cabinet');
     }
      // 4. 重置主表信息：洗掉旧单号、清空电话、加注“副本”、状态重置为编辑中
      setQuoteInfo({
        quoteNo: generateQuoteNo(),
        customerName: (quote.customer_name || '未填姓名') + ' (副本)',
        customerPhone: '', // 安全防呆：清空电话
        deliveryAddress: quote.delivery_address || '', 
        status: '编辑中',
        terms_content: quote.terms_content || rules.terms_template || DEFAULT_TERMS,
        discountFinalPrice: '', // 清空历史折扣价
        surcharges: quote.surcharges ? JSON.parse(JSON.stringify(quote.surcharges)) : [] // 【深拷贝】：确保彻底脱离原单
      });

      // 5. 执行视图跳转
      setSalesOrigin('sales-history');
      setCurrentView('sales');
      
      toast.success("报价已成功复制，请修改客户信息");
    } catch (err) {
      toast.error('复制报价失败: ' + err.message);
    } finally {
      setIsLoading(false);
    }
  };
  
  const activeCabinet = quoteCabinets.find(c => c.id === activeCabinetId) || quoteCabinets[0];
  
  // 【目标三：台面长度自动同步柜体（石材柜）】
  const updateActiveCabinet = (field, value) => { 
    setQuoteCabinets(prev => prev.map(c => {
      if (c.id !== activeCabinetId) return c;
      const updatedCab = { ...c, [field]: value };
      
      // 如果是石材柜且修改了宽度，自动同步台面长度及小计
      if (updatedCab.material_type === 'stone' && field === 'width') {
         const newWidth = parseFloat(value) || 0;
         const newQty = newWidth / 1000;
         const ct = updatedCab.countertop || DEFAULT_COUNTERTOP;
         const price = parseFloat(ct.unitPrice || ct.unit_price) || 0;
         const adj = parseFloat(ct.adjustment) || 0;
         const specialPrice = (ct.specialItems || []).reduce((sum, sp) => sum + ((parseFloat(sp.quantity) || 0) * (parseFloat(sp.unitPrice) || 0)), 0);
         
         updatedCab.countertop = { ...ct, quantity: newQty, subtotal: (newQty * price) + adj + specialPrice };
      }
      return updatedCab;
    })); 
  };
  
  const handleAddCabinet = () => {
  const newId = 'cab-' + Date.now();
  setQuoteCabinets([...quoteCabinets, { 
    id: newId, space: '次卧', cabinetType: '衣柜', width: '', height: '', depth: '',
    cabinet_mat_id: '', snap_cabinet_brand: '', snap_cabinet_color: '', cabinet_thickness: '18', cabinet_material_remark: '', snap_back_panel_spec: '9mm标准', cabinet_unit_adjustment: '', door_material_remark: '',
    door_mat_id: '', snap_door_brand: '', snap_door_color: '', snap_door_surface_finish: '', door_unit_adjustment: '', upgrades: [], material_type: 'panel',
    countertop: { ...DEFAULT_COUNTERTOP }
  }]);
  setActiveCabinetId(newId);
  setActiveMode('cabinet');
};

const handleCopyCabinet = (e, cab) => {
  e.stopPropagation();
  const newId = 'cab-' + Date.now() + Math.floor(Math.random()*1000);
  const newCab = { ...cab, id: newId, space: cab.space + ' (副本)', upgrades: JSON.parse(JSON.stringify(cab.upgrades || [])) };
  setQuoteCabinets([...quoteCabinets, newCab]);
  setActiveCabinetId(newId);
  setActiveMode('cabinet');
  showToast('柜体已复制');
};

const handleDeleteCabinet = (e, id) => {
  e.stopPropagation();
  if (quoteCabinets.length <= 1 && quotePanels.length === 0) {
    showToast('订单至少需要保留一个空间柜体或定制板件', 'error');
    return;
  }
  const newList = quoteCabinets.filter(c => c.id !== id);
  setQuoteCabinets(newList);
  if (newList.length === 0) {
    setActiveCabinetId(null);
    if (quotePanels.length > 0) {
      setActivePanelId(quotePanels[0].id);
      setActiveMode('panel');
    }
  } else if (activeCabinetId === id) {
    setActiveCabinetId(newList[0].id);
  }
};

// === 【新增】：独立定制板件管理引擎 ===
const activePanel = quotePanels.find(p => p.id === activePanelId) || quotePanels[0] || null;

const updateActivePanel = (field, value) => {
  setQuotePanels(prev => prev.map(p => p.id === activePanelId ? { ...p, [field]: value } : p));
};

const handleAddPanel = () => {
  const newId = 'panel-' + Date.now();
  const newPanel = {
    id: newId,
    name: '定制门板',
    width: '',
    height: '',
    qty: 1,
    open_direction: '', // 固定选项：'左开' | '右开' | '对开' | ''
    door_mat_id: '',
    snap_door_name: '',
    snap_door_base_price: 0,
    snap_door_surface_finish: '',
    snap_door_brand: '',
    snap_door_color: '',
    door_unit_adjustment: '',
    remark: '',
    snap_min_area: parseFloat(rules.panel_min_area) || 0.1, // 记录创建时的后台最低计价面积快照
    upgrades: [],
    sort_order: quotePanels.length + 1
  };
  setQuotePanels([...quotePanels, newPanel]);
  setActivePanelId(newId);
  setActiveMode('panel');
};

const handleCopyPanel = (e, panel) => {
  e.stopPropagation();
  const newId = 'panel-' + Date.now() + Math.floor(Math.random() * 1000);
  // 深拷贝：彻底隔离新旧板件及内部所有升级工艺
  const copied = JSON.parse(JSON.stringify(panel));
  copied.id = newId;
  copied.name = panel.name || '定制板件';
  copied.sort_order = quotePanels.length + 1;
  copied.upgrades = (copied.upgrades || []).map((u, idx) => ({
    ...u,
    id: 'pupg-copy-' + Date.now() + '-' + idx + '-' + Math.floor(Math.random() * 1000)
  }));
  setQuotePanels([...quotePanels, copied]);
  setActivePanelId(newId);
  setActiveMode('panel');
  showToast('板件已完整复制');
};

const handleDeletePanel = (e, id) => {
  e.stopPropagation();
  if (quotePanels.length <= 1 && quoteCabinets.length === 0) {
    showToast('订单至少需要保留一个空间柜体或定制板件', 'error');
    return;
  }
  const newList = quotePanels.filter(p => p.id !== id).map((item, idx) => ({ ...item, sort_order: idx + 1 }));
  setQuotePanels(newList);
  if (newList.length === 0) {
    setActivePanelId(null);
    if (quoteCabinets.length > 0) {
      setActiveCabinetId(quoteCabinets[0].id);
      setActiveMode('cabinet');
    }
  } else if (activePanelId === id) {
    setActivePanelId(newList[0].id);
  }
};

  // ==========================================
  // 【核心引擎代码：未做任何修改】
  // ==========================================
  const calculateCabinetDetails = (cab) => {
    let result = {
      qty: 0, calcMethod: '未计算', cabinetPortionTotal: 0, doorPortionTotal: 0, 
      upgradePortionTotal: 0, baseTotal: 0, finalCabUnitPrice: 0, finalDoorUnitPrice: 0, calculatedUpgrades: []
    };
    let w = parseFloat(cab.width) || 0;
    let h = parseFloat(cab.height) || 0;
    let d = parseFloat(cab.depth) || 0;
    if (!w || !h || !d) return result; 

    // 1. 计算规则判定
    let area = Math.max((w * h) / 1000000, rules.minimum_area || 1);
    let meter = Math.max(w / 1000, (rules.minimum_width || 1000) / 1000);
    let isArea = h > (rules.height_threshold || 1000);
    result.qty = isArea ? area : meter;
    result.calcMethod = isArea ? `投影面积 (${result.qty.toFixed(2)}㎡)` : `延米 (${result.qty.toFixed(2)}m)`;

    // 2. 基础单价与人工调价
    let cabMat = cabinets.find(m => m.id === cab.cabinet_mat_id);
    let doorMat = doors.find(m => m.id === cab.door_mat_id);
    let systemBaseDoorPrice = doorMat ? parseFloat(doorMat.base_price) || 0 : 0; 
    let baseCabPrice = cabMat ? parseFloat(cabMat.base_price) || 0 : 0;
    let shallowCabPrice = cabMat ? parseFloat(cabMat.shallow_price) || 0 : 0;
    let noDoorFactor = cabMat ? parseFloat(cabMat.no_door_factor) || 1 : 1;
    
    result.finalCabUnitPrice = baseCabPrice + (parseFloat(cab.cabinet_unit_adjustment) || 0);
    let finalShallowUnitPrice = shallowCabPrice + (parseFloat(cab.cabinet_unit_adjustment) || 0);
    result.finalDoorUnitPrice = systemBaseDoorPrice + (parseFloat(cab.door_unit_adjustment) || 0);

   // 3. 深度逻辑算法 (V4.0 比例算法重构)
    let hasDoor = doorMat && doorMat.door_type !== '无门板';
    let stdDepth = rules.standard_depth || 600;
    let shallowDepth = rules.shallow_depth || 295;
    let unitCabCost = 0;
    let unitDoorCost = hasDoor ? result.finalDoorUnitPrice : 0;

    // 基础柜体费用(不再直接乘超深比例)
    if (!hasDoor) {
      if (d <= shallowDepth) unitCabCost = finalShallowUnitPrice * noDoorFactor;
      else unitCabCost = result.finalCabUnitPrice * noDoorFactor;
    } else {
      if (d <= shallowDepth) unitCabCost = finalShallowUnitPrice;
      else unitCabCost = result.finalCabUnitPrice;
    }

    let baseCabinetTotal = unitCabCost * result.qty;
    let excessDepthFee = 0;
    let depthRatio = 1;

    // 独立计算超深比例和费用
    if (rules.depth_overage_enabled !== false && d > stdDepth) {
      depthRatio = d / stdDepth;
      excessDepthFee = (baseCabinetTotal * depthRatio) - baseCabinetTotal;
    }

    // 最终合并
    result.baseCabinetCost = baseCabinetTotal; // 供 UI 单独展示基础费用
    result.excessDepthFee = excessDepthFee;    // 供 UI 单独展示超深附加费
    result.depthRatio = depthRatio;            // 供保存快照
    
    // 【核心闭环】：基础费用 + 超深费用 = 最终柜体部分费用 (参与后续 baseTotal 汇算)
    result.cabinetPortionTotal = baseCabinetTotal + excessDepthFee; 
    result.doorPortionTotal = unitDoorCost * result.qty;

    // 4. 升级工艺引擎
    let upgradesTotal = 0;
    result.calculatedUpgrades = (cab.upgrades || []).map(upg => {
      let inputQty = parseFloat(upg.input_quantity) || 0;
      let calcQty = inputQty;
      
      let snapOriginalPrice = parseFloat(upg.snap_original_unit_price) || 0;
      let priceAdj = parseFloat(upg.unit_price_adjustment) || 0;
      let snapFinalPrice = snapOriginalPrice + priceAdj;
      let minQty = parseFloat(upg.minimum_quantity) || 0;
      
      if (upg.calculation_type === '按柜宽自动算') {
        const sysCalc = w / 1000;
        // 【V4.0优化】：如果有明确的人工输入值，且不等于默认初始0，优先用人工，否则用系统算出值
        calcQty = (inputQty > 0) ? Math.max(inputQty, minQty) : sysCalc; 
        // 引擎不该改写 inputQty，保留原始值
      } else if (upg.calculation_type === '超额抽屉规则' || upg.calculation_type === 'excess_drawer') {
        let standard = Math.max(1, Math.round(w / 1000));
        calcQty = Math.max(0, inputQty - standard);
      } else if (upg.upgrade_effect_type === 'replace') {
        let baseArea = (upg.manual_door_area !== '' && upg.manual_door_area !== null && !isNaN(parseFloat(upg.manual_door_area))) 
          ? parseFloat(upg.manual_door_area) 
          : (w * h / 1000000);
        calcQty = Math.max(baseArea, minQty);
      } else if (upg.calculation_type !== '人工直接输金额') {
        calcQty = Math.max(inputQty, minQty);
      }

      let finalAmount = 0;
      
      if (upg.calculation_type === '人工直接输金额' || upg.upgrade_effect_type === 'manual') {
        finalAmount = inputQty; // Amount is directly inputted
        calcQty = 1;
      } else if (upg.upgrade_effect_type === 'replace' && upg.replace_calculation_mode === 'full_price') {
        // V3.3 修正：(升级终价 - 原底价) * 计算后的数量
        finalAmount = calcQty * (snapFinalPrice - systemBaseDoorPrice);
      } else {
        finalAmount = calcQty * snapFinalPrice;
      }
      
      upgradesTotal += finalAmount;
      return { 
        ...upg, 
        calculatedQty: calcQty, 
        finalAmount, 
        snap_base_door_price: systemBaseDoorPrice,
        snap_final_unit_price: snapFinalPrice
      };
    });

    result.upgradePortionTotal = upgradesTotal;
    result.baseTotal = result.cabinetPortionTotal + result.doorPortionTotal + result.upgradePortionTotal;
    return result;
  };
  // ==========================================
  // 【核心引擎代码结束】
  // ==========================================
// ==========================================
  // 【新增】：独立定制板件计价引擎（与空间柜体引擎彻底隔离）
  // ==========================================
  const calculatePanelDetails = (panel) => {
    const result = {
      singleActualArea: 0,
      singleBillableArea: 0,
      totalBillableArea: 0,
      minAreaUsed: 0.1,
      qty: 0,
      finalUnitPrice: 0,
      panelBaseCost: 0,
      panelUpgradeCost: 0,
      panelTotalCost: 0,
      calculatedUpgrades: []
    };
    if (!panel) return result;

    const w = parseFloat(panel.width) || 0;
    const h = parseFloat(panel.height) || 0;
    const qty = Math.max(0, parseFloat(panel.qty) || 0);
    // 优先读取板件自身保存的历史快照，兜底读取后台独立参数 panel_min_area（默认 0.1㎡）
    const minArea = (panel.snap_min_area !== undefined && panel.snap_min_area !== null && panel.snap_min_area !== '')
      ? parseFloat(panel.snap_min_area)
      : (parseFloat(rules.panel_min_area) || 0.1);

    result.qty = qty;
    result.minAreaUsed = minArea;

    // 1. 严格按单块独立套用最低计价面积
    if (w > 0 && h > 0 && qty > 0) {
      result.singleActualArea = (w * h) / 1000000;
      result.singleBillableArea = Math.max(result.singleActualArea, minArea);
      result.totalBillableArea = result.singleBillableArea * qty;
    }

    // 2. 板件基础费用（读取板件自身材料底价快照 + 人工调价）
    const baseDoorPrice = parseFloat(panel.snap_door_base_price) || 0;
    const adj = parseFloat(panel.door_unit_adjustment) || 0;
    result.finalUnitPrice = baseDoorPrice + adj;
    result.panelBaseCost = result.totalBillableArea * result.finalUnitPrice;

    // 3. 板件专属升级工艺核算（与基础费用严格分离，防止重复计价）
    let upgTotal = 0;
    result.calculatedUpgrades = (panel.upgrades || []).map(upg => {
      const inputQty = parseFloat(upg.input_quantity) || 0;
      const snapOriginalPrice = parseFloat(upg.snap_original_unit_price) || 0;
      const priceAdj = parseFloat(upg.unit_price_adjustment) || 0;
      const snapFinalPrice = snapOriginalPrice + priceAdj;
      const minQty = parseFloat(upg.minimum_quantity) || 0;

      let calcQty = inputQty;
      if (upg.calculation_type === '按柜宽自动算') {
        const sysCalc = w / 1000;
        calcQty = inputQty > 0 ? Math.max(inputQty, minQty) : sysCalc;
      } else if (upg.upgrade_effect_type === 'replace') {
        const baseArea = (upg.manual_door_area !== '' && upg.manual_door_area !== null && !isNaN(parseFloat(upg.manual_door_area)))
          ? parseFloat(upg.manual_door_area)
          : result.totalBillableArea;
        calcQty = Math.max(baseArea, minQty);
      } else if (upg.calculation_type !== '人工直接输金额' && upg.upgrade_effect_type !== 'manual') {
        calcQty = Math.max(inputQty, minQty);
      }

      let finalAmount = 0;
      if (upg.calculation_type === '人工直接输金额' || upg.upgrade_effect_type === 'manual') {
        finalAmount = inputQty;
        calcQty = 1;
      } else if (upg.upgrade_effect_type === 'replace' && upg.replace_calculation_mode === 'full_price') {
        finalAmount = calcQty * (snapFinalPrice - baseDoorPrice);
      } else {
        finalAmount = calcQty * snapFinalPrice;
      }

      upgTotal += finalAmount;
      return {
        ...upg,
        calculatedQty: calcQty,
        finalAmount,
        snap_base_door_price: baseDoorPrice,
        snap_final_unit_price: snapFinalPrice
      };
    });

    result.panelUpgradeCost = upgTotal;
    result.panelTotalCost = result.panelBaseCost + result.panelUpgradeCost;
    return result;
  };

  // 【新增】：跨板件升级工艺自动合并统计函数（供阶段六汇总表使用）
  const aggregatePanelUpgrades = (panels) => {
    const map = new Map();
    (panels || []).forEach(panel => {
      const calcs = calculatePanelDetails(panel);
      calcs.calculatedUpgrades.forEach(upg => {
        const unitPrice = upg.snap_final_unit_price || 0;
        const unit = upg.unit || '项';
        const key = `${upg.name}__${unit}__${unitPrice.toFixed(2)}__${upg.calculation_type || ''}`;
        if (map.has(key)) {
          const existing = map.get(key);
          existing.totalQty += Number(upg.calculatedQty || 0);
          existing.totalAmount += Number(upg.finalAmount || 0);
        } else {
          map.set(key, {
            key,
            name: upg.name,
            unit,
            unitPrice,
            calculation_type: upg.calculation_type,
            totalQty: Number(upg.calculatedQty || 0),
            totalAmount: Number(upg.finalAmount || 0)
          });
        }
      });
    });
    return Array.from(map.values());
  };

const handleConfirmAddUpgrade = () => {
    const item = upgradeModal.selectedItem;
    if (!item) return;

    // 【第一重防呆】：一级工艺起算量硬拦截
    const minQ = parseFloat(item.minimum_quantity) || 0;
    let finalInputQty = parseFloat(upgradeModal.inputQty) || 0;
    
    if (item.calculation_type === '按柜宽自动算') {
      if (upgradeModal.inputQty !== '' && finalInputQty < minQ) {
         finalInputQty = minQ;
         showToast(`人工数值不得低于起算量 ${minQ}，已自动修正！`, 'error');
      }
    } else if (item.calculation_type !== '按柜宽自动算' && item.calculation_type !== '人工直接输金额') {
      if (!upgradeModal.inputQty) { showToast('请输入数量或金额', 'error'); return; }
      if (finalInputQty < minQ) {
         finalInputQty = minQ;
         showToast(`数量不得低于最低起算量 ${minQ}，已自动修正！`, 'error');
         return; // 强制要求用户看到提示后再次点击
      }
    }

    const parentId = 'upg-' + Date.now();
    
    // 生成一级工艺记录
    const newUpgrade = {
      id: parentId, item_id: item.id, name: item.name, category: item.upgrade_category, unit: item.unit, 
      snap_original_unit_price: item.unit_price, unit_price_adjustment: parseFloat(upgradeModal.unit_price_adjustment) || 0,
      calculation_type: item.calculation_type, upgrade_effect_type: item.upgrade_effect_type, replace_calculation_mode: item.replace_calculation_mode,
      input_quantity: finalInputQty, minimum_quantity: item.minimum_quantity,
      manual_door_area: upgradeModal.manual_door_area, remark: upgradeModal.inputRemark || '', combo_type: 'single',
      parent_record_id: null
    };

    let itemsToAdd = [newUpgrade];

    // 【V4.08 真实关系映射】：从全局 subUpgrades 中筛出属于该工艺的二级工艺，直接带出
    const relatedSubs = subUpgrades.filter(sub => sub.parent_upgrade_id === item.id);
    let childCorrectionMsg = '';

    if (relatedSubs.length > 0) {
      relatedSubs.forEach((childItem, index) => {
        // ⚠️ 核心修复：移除了所有的 ?. 语法，保证编译 100% 通过
        let childInput = parseFloat(upgradeModal.subInputs && upgradeModal.subInputs[childItem.id]) || 0;
        const childMin = parseFloat(childItem.minimum_quantity) || 0;
        
        // 自动纠正：低于后台设置的起算量，强行拉回
        if (childInput < childMin) {
            childInput = childMin; 
            childCorrectionMsg = `部分附属工艺低于自身起算量，已自动纠正`;
        }
        
        itemsToAdd.push({
          id: parentId + '-child-' + index, item_id: childItem.id, name: childItem.name, category: item.upgrade_category, 
          unit: childItem.unit, snap_original_unit_price: childItem.unit_price, unit_price_adjustment: 0,
          calculation_type: childItem.calculation_type, upgrade_effect_type: childItem.upgrade_effect_type, replace_calculation_mode: null,
          input_quantity: childInput, minimum_quantity: childItem.minimum_quantity,
          manual_door_area: '', remark: childItem.description || '', // 继承二级工艺后台填的说明
          combo_type: 'single',
          parent_record_id: parentId // 绝对隔离：绑定父子关系快照
        });
      });
      showToast(`已添加工艺。${childCorrectionMsg}`);
    } else {
      showToast(`已添加工艺: ${item.name}`);
    }

    if (activeMode === 'panel' && activePanel) {
    const baseLen = (activePanel.upgrades || []).length;
    const panelItems = itemsToAdd.map((it, i) => ({ ...it, sort_order: baseLen + i }));
    updateActivePanel('upgrades', [...(activePanel.upgrades || []), ...panelItems]);
  } else {
    updateActiveCabinet('upgrades', [...(activeCabinet.upgrades || []), ...itemsToAdd]);
  }
  setUpgradeModal({ ...upgradeModal, isOpen: false, selectedItem: null, inputQty: '', inputRemark: '', unit_price_adjustment: 0, manual_door_area: '' });
};
const handleRemoveUpgrade = (upgId) => {
  updateActiveCabinet('upgrades', (activeCabinet.upgrades || []).filter(u => u.id !== upgId));
};
const handleRemovePanelUpgrade = (upgId) => {
  updateActivePanel('upgrades', (activePanel?.upgrades || []).filter(u => u.id !== upgId));
};

  const handleSaveDraft = async () => {
    // 【修复 1】：前置校验拦截必须即时提示
    if (!quoteInfo.customerName) { toast.error('请填写客户姓名'); return; }
    if (!isValidPhone(quoteInfo.customerPhone)) { toast.error('手机号码格式不正确'); return; }
    setIsLoading(true);

    try {
      // 【阶段八更新】：空间柜体 + 独立定制板件统一核算并持久化保存
       const cabinetBusinessTotal = quoteCabinets.reduce((sum, cab) => {
         const cabBase = calculateCabinetDetails(cab).baseTotal;
         const cabCountertop = (cab.countertop && cab.countertop.enabled) ? (Number(cab.countertop.subtotal) || 0) : 0;
         return sum + cabBase + cabCountertop;
       }, 0);
    
       const normalizedPanels = (quotePanels || []).map((p, idx) => ({
         ...p,
         sort_order: idx + 1,
         snap_min_area: (p.snap_min_area !== undefined && p.snap_min_area !== null && p.snap_min_area !== '')
           ? parseFloat(p.snap_min_area)
           : (parseFloat(rules.panel_min_area) || 0.1),
         upgrades: (p.upgrades || []).map((u, uIdx) => ({ ...u, sort_order: uIdx }))
       }));
    
       const panelBusinessTotal = normalizedPanels.reduce((sum, p) => {
         const pCalc = calculatePanelDetails(p);
         return sum + pCalc.panelBaseCost + pCalc.panelUpgradeCost;
       }, 0);
    
       const baseGrandTotal = cabinetBusinessTotal + panelBusinessTotal;
       const surchargesTotal = (quoteInfo.surcharges || []).reduce((sum, item) => sum + calculateSurchargeAmount(item, baseGrandTotal), 0);
       const finalGrandTotal = baseGrandTotal + surchargesTotal;
    
       const quotePayload = {
         quote_no: quoteInfo.quoteNo, customer_name: quoteInfo.customerName,
         customer_phone: quoteInfo.customerPhone, delivery_address: quoteInfo.deliveryAddress,
         status: quoteInfo.status === '编辑中' ? '已保存草稿' : quoteInfo.status,
         total_amount: finalGrandTotal, updated_at: new Date().toISOString(),
         terms_content: quoteInfo.terms_content, terms_version: 'v1.0',
         discount_final_price: parseFloat(quoteInfo.discountFinalPrice) || null,
         surcharges: quoteInfo.surcharges,
         custom_panels: normalizedPanels // 【新增】：持久化保存定制板件完整快照
       };

      let currentQuoteId = null;
      // 标记是否是第一次保存（如果是第一次，数据库里根本没有旧的柜体/工艺需要清理，从而避免空转引发报错）
      let isExisting = false; 

      const { data: existingQuote, error: checkErr } = await supabase
        .from('quotes')
        .select('id')
        .eq('quote_no', quoteInfo.quoteNo)
        .limit(1)
        .maybeSingle();

      if (checkErr) throw checkErr;

      if (existingQuote) {
        const { error: updateErr } = await supabase
          .from('quotes')
          .update(quotePayload)
          .eq('id', existingQuote.id);
        if (updateErr) throw updateErr;
        currentQuoteId = existingQuote.id;
        isExisting = true; // 确认是更新历史记录
      } else {
        const { data: newQuote, error: insertErr } = await supabase
          .from('quotes')
          .insert([quotePayload])
          .select('id')
          .single();
        if (insertErr) throw insertErr;
        currentQuoteId = newQuote.id;
      }

      if (!currentQuoteId) throw new Error("无法获取主单据 ID");

 // 【V4.0 修复】：彻底告别 quote_id 不存在的报错，改为通过 cabinet_id 级联清理
      if (isExisting) {
        // 先查出属于这个订单的旧柜体 IDs
        const { data: oldCabs } = await supabase.from('quote_cabinets').select('id').eq('quote_id', currentQuoteId);
        if (oldCabs && oldCabs.length > 0) {
          const oldCabIds = oldCabs.map(c => c.id);
          // 依靠 cabinet_id 清理旧工艺
          const { error: upgDelErr } = await supabase.from('quote_upgrades').delete().in('cabinet_id', oldCabIds);
          if (upgDelErr) console.warn("清理旧工艺时遇到警告:", upgDelErr);
        }
        // 最后清理旧柜体
        const { error: cabDelErr } = await supabase.from('quote_cabinets').delete().eq('quote_id', currentQuoteId);
        if (cabDelErr) console.warn("清理旧柜体时遇到警告:", cabDelErr);
      }

      for (const cab of quoteCabinets) {
        // 【修复 4】：持久化写入监控验证
        console.log('保存前countertop:', cab.countertop);
        const calcs = calculateCabinetDetails(cab);
        // 【V4.0 新增】：安全抓取字典快照，用于高精度展示
        const cabDict = cabinets.find(m => m.id === cab.cabinet_mat_id);
        const doorDict = doors.find(m => m.id === cab.door_mat_id);
        const { data: insertedCab, error: cabErr2 } = await supabase.from('quote_cabinets').insert([{
          quote_id: currentQuoteId, 
          sort_order: cab.sort_order || 0, // 【核心修复 2：将排序值保存进数据库】
          name: `${cab.space}｜${cab.cabinetType}`, 
          width: parseFloat(cab.width) || 0, height: parseFloat(cab.height) || 0, depth: parseFloat(cab.depth) || 0,
          name: `${cab.space}｜${cab.cabinetType}`, 
          width: parseFloat(cab.width) || 0, height: parseFloat(cab.height) || 0, depth: parseFloat(cab.depth) || 0,
          cabinet_mat_id: cab.cabinet_mat_id || null, door_mat_id: cab.door_mat_id || null,
          cabinet_thickness: parseFloat(cab.cabinet_thickness) || null,
          snap_cabinet_brand: cab.snap_cabinet_brand || '', snap_cabinet_color: cab.snap_cabinet_color || '',
          snap_door_brand: cab.snap_door_brand || '', snap_door_color: cab.snap_door_color || '',
          snap_back_panel_spec: cab.snap_back_panel_spec || '',
          cabinet_unit_adjustment: parseFloat(cab.cabinet_unit_adjustment) || 0,
          door_unit_adjustment: parseFloat(cab.door_unit_adjustment) || 0,
          snap_final_cabinet_price: calcs.finalCabUnitPrice, snap_final_door_price: calcs.finalDoorUnitPrice,
          cabinet_material_remark: cab.cabinet_material_remark || '',
          door_material_remark: cab.door_material_remark || '', // 核心修复：确保门板备注存入数据库
          cabinet_total_price: calcs.baseTotal,
          // 【V4.0快照补充】
          snap_cabinet_material_name: cabinets.find(m => m.id === cab.cabinet_mat_id)?.name || '',
          snap_door_material_name: doors.find(m => m.id === cab.door_mat_id)?.door_type || '',
          snap_door_surface_finish: cab.snap_door_surface_finish || '', // 直接取工作台人工确认后的值
          excess_depth_fee: calcs.excessDepthFee,
          snap_standard_depth: rules.standard_depth || 600,
          snap_depth_ratio: calcs.depthRatio,
          snap_base_cabinet_cost: calcs.baseCabinetCost,
          // 【修复】：确保保存时不丢失 enabled 状态
          countertop: cab.countertop ? {
            ...cab.countertop,
            enabled: cab.countertop.enabled ?? true
          } : null,
          // 【V4.0 补充核心展示快照】：
          snap_cabinet_material_name: cabDict ? cabDict.name : '',
          snap_door_material_name: doorDict ? doorDict.name : '', // 修正：读取后台门板的具体名称
          snap_door_surface_finish: doorDict ? doorDict.surface_finish : ''
        }]).select().single();
        if (cabErr2) throw cabErr2;

        if (cab.upgrades && cab.upgrades.length > 0) {
          const upgradeInserts = cab.upgrades.map((u, i) => {
            const calculatedMatch = calcs.calculatedUpgrades.find(cu => cu.id === u.id);
            return {
              cabinet_id: insertedCab.id, 
              upgrade_item_id: u.item_id || null, // null 则为自定义
              is_custom: u.type === 'custom',     // 【新增】：写入临时项标记
              sort_order: u.sort_order !== undefined ? u.sort_order : i, // 【核心修复】：持久化写入当前人工排序
              quantity: calculatedMatch.calculatedQty, unit: u.unit || '', remark: u.remark || '',
              snap_unit_price: calculatedMatch.snap_final_unit_price, snap_upgrade_effect_type: u.upgrade_effect_type,
              snap_upgrade_name: u.name, snap_base_door_price: calculatedMatch.snap_base_door_price,
              snap_upgrade_price: calculatedMatch.finalAmount,
              snap_original_unit_price: u.snap_original_unit_price,
              unit_price_adjustment: u.unit_price_adjustment,
              snap_final_unit_price: calculatedMatch.snap_final_unit_price,
              input_quantity: u.input_quantity,
              calculated_quantity: calculatedMatch.calculatedQty,
              manual_door_area: u.manual_door_area ? parseFloat(u.manual_door_area) : null,
              parent_record_id: u.parent_record_id,
              snap_material: u.snap_material,
              snap_style: u.snap_style,
              snap_specification: u.snap_specification
            };
          });
          const { error: upgErr } = await supabase.from('quote_upgrades').insert(upgradeInserts);
          if (upgErr) throw upgErr;
        }
      }
      setQuoteInfo(prev => ({ ...prev, status: '已保存草稿' }));
      // 【修复 1】：保存成功直接调用 toast
      toast.success('保存成功 / Saved successfully');
    } catch (err) { 
      console.error("保存失败详情:", err);
      let msg = "保存失败";
      if (err.message && (err.message.includes("null") || err.message.includes("required"))) {
        msg = "请填写完整必填信息";
      } else {
        msg = `保存失败: ${err.message || '未知数据库错误'}`;
      }
      // 【修复 1】：失败立即弹出 toast
      toast.error(msg); 
    } finally { 
      setIsLoading(false); 
    }
  };

const renderUpgradeModal = () => {
    if (!upgradeModal.isOpen) return null;
    const activeUpgrades = upgrades.filter(u => u.status === true);
    const categories = ['门板升级', '五金系统', '灯光系统', '木作工艺', '其他'];
    
    const filteredItems = activeUpgrades.filter(u => {
      const isCategoryMatch = (u.upgrade_category || '其他') === upgradeModal.activeCategory;
      const isSearchMatch = u.name && u.name.toLowerCase().includes(upgradeSearchQuery.toLowerCase());
      return isCategoryMatch && isSearchMatch;
    });

    return (
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-6">
        <div className="bg-white rounded-3xl w-full max-w-5xl h-[80vh] shadow-2xl flex flex-col overflow-hidden">
          <div className="flex justify-between items-center p-6 border-b border-gray-100">
            <h2 className="text-xl font-black text-gray-900">✨ 挑选升级与工艺系统</h2>
            <button onClick={() => { setUpgradeModal({...upgradeModal, isOpen: false}); setUpgradeSearchQuery(''); }} className="w-10 h-10 bg-gray-100 rounded-full font-bold text-gray-600">✕</button>
          </div>
          <div className="flex flex-1 overflow-hidden">
            <div className="w-48 bg-gray-50 border-r border-gray-100 flex flex-col p-4 gap-2">
              {categories.map(cat => (
                <button key={cat} onClick={() => { setUpgradeModal({...upgradeModal, activeCategory: cat, selectedItem: null}); setUpgradeSearchQuery(''); }}
                  className={`text-left px-4 py-3 rounded-xl font-bold text-sm ${upgradeModal.activeCategory === cat ? 'bg-black text-white' : 'text-gray-500 hover:bg-white'}`}>
                  {cat}
                </button>
              ))}
            </div>
            
            <div className="flex-1 flex overflow-hidden">
              <div className="flex-1 flex flex-col border-r border-gray-100 bg-white">
                <div className="p-4 border-b border-gray-50">
                   <input type="text" placeholder={`在 "${upgradeModal.activeCategory}" 中搜索工艺...`} 
                          value={upgradeSearchQuery} onChange={e => setUpgradeSearchQuery(e.target.value)} 
                          className="w-full bg-gray-50 border border-gray-200 p-3 rounded-xl text-sm font-bold focus:bg-white outline-none focus:border-black transition-colors" />
                </div>
                <div className="flex-1 overflow-y-auto p-4 grid grid-cols-2 gap-4 content-start">
                  {filteredItems.map(item => (
                  <div key={item.id} onClick={() => {
                      const relSubs = subUpgrades.filter(s => s.parent_upgrade_id === item.id);
                      const initialSubInputs = {};
                      // 选中时，读取每个二级工艺自己的最低起算量作为默认值
                      relSubs.forEach(s => initialSubInputs[s.id] = s.minimum_quantity > 0 ? s.minimum_quantity : 1);
                      setUpgradeModal({...upgradeModal, selectedItem: item, inputQty: '', inputRemark: '', subInputs: initialSubInputs});
                  }}
                    className={`p-4 border-2 rounded-2xl cursor-pointer ${upgradeModal.selectedItem?.id === item.id ? 'border-black bg-gray-50' : 'border-gray-100 hover:border-gray-300'}`}>
                    <div className="flex justify-between font-bold mb-2">
                      <span>
                        {item.name}
                        {item.description && <span className="text-rose-500 ml-1 font-normal text-xs">（{item.description}）</span>}
                      </span>
                      <span className="text-xs border px-1 rounded">{item.calculation_type}</span>
                    </div>
                    <div className="text-sm font-black text-rose-600">¥{item.unit_price} <span className="text-xs text-gray-400">/ {item.unit}</span></div>
                  </div>
                ))}
                </div>
              </div>    
              <div className="w-80 bg-gray-50/50 p-6 flex flex-col">
                {upgradeModal.selectedItem ? (
                  <div className="flex flex-col h-full">
                    <div className="mb-6"><div className="text-xl font-black">{upgradeModal.selectedItem.name}</div></div>
                   
                   {/* 这里是修复关键点：完全闭合内部函数块 */}
                   {(() => {
                      const isExcessDrawer = upgradeModal.selectedItem.calculation_type === 'excess_drawer' || upgradeModal.selectedItem.calculation_type === '超额抽屉规则';
                      return (
                        <div className="space-y-5 flex-1 overflow-y-auto pr-2">
                          <div>
                            <label className="block text-xs font-bold text-gray-600 mb-2">
                              {upgradeModal.selectedItem.calculation_type === '人工直接输金额' ? '输入总金额 (元)' : 
                               isExcessDrawer ? '输入实际抽屉数量' : 
                               `输入原始数量 (${upgradeModal.selectedItem.unit})`}
                            </label>
                            {upgradeModal.selectedItem.calculation_type === '按柜宽自动算' ? (
                              <div className="space-y-2">
                                <div className="bg-blue-50 text-blue-800 p-3 rounded-xl text-xs font-bold flex justify-between items-center">
                                  <span>🤖 系统按宽自动计算 (默认: {((activeMode === 'panel' ? activePanel?.width : activeCabinet?.width) || 0) / 1000})</span>
                                </div>
                                <input type="number" placeholder={`留空则系统自动算; 若调整不得低于起算量 ${upgradeModal.selectedItem.minimum_quantity||0}`} value={upgradeModal.inputQty} onChange={e=>setUpgradeModal({...upgradeModal, inputQty:e.target.value})} className="w-full border-2 border-blue-200 p-3 rounded-xl font-black text-lg bg-white" />
                              </div>
                            ) : (
                              <>
                                <input type="number" value={upgradeModal.inputQty} onChange={e=>setUpgradeModal({...upgradeModal, inputQty:e.target.value})} className="w-full border-2 border-gray-200 p-4 rounded-xl font-black text-xl" />
                               {isExcessDrawer && (() => {
                                  const w = parseFloat(activeMode === 'panel' ? activePanel?.width : activeCabinet?.width) || 0;
                                  const standard = Math.max(1, Math.round(w / 1000));
                                  const input = parseFloat(upgradeModal.inputQty) || 0;
                                  const excess = Math.max(0, input - standard);
                                  const cost = excess * parseFloat(upgradeModal.selectedItem.unit_price || 0);
                                  return (
                                    <div className="mt-4 bg-rose-50/50 p-4 rounded-xl border border-rose-100 space-y-2 text-sm">
                                      <div className="flex justify-between"><span className="text-gray-500 font-bold">当前柜宽:</span><span className="font-bold">{w} mm</span></div>
                                      <div className="flex justify-between"><span className="text-gray-500 font-bold">系统标配数量:</span><span className="font-bold">{standard} 个</span></div>
                                      <div className="flex justify-between"><span className="text-gray-500 font-bold">客户实际数量:</span><span className="font-bold">{input} 个</span></div>
                                      <div className="flex justify-between"><span className="text-gray-500 font-bold">超额计费数量:</span><span className="font-black text-rose-600">{excess} 个</span></div>
                                      <div className="flex justify-between border-t border-rose-200 pt-2 mt-2"><span className="font-bold text-gray-800">预计超额费用:</span><span className="font-black text-rose-600">¥{cost.toFixed(0)}</span></div>
                                    </div>
                                  );
                                })()}
                              </>
                            )}
                          </div>
                          
                          <div className="grid grid-cols-2 gap-4">
                            {!isExcessDrawer && (
                              <div>
                                <label className="block text-xs font-bold text-gray-600 mb-2">人工单价调整 (元)</label>
                                <input type="number" placeholder="+0" value={upgradeModal.unit_price_adjustment} onChange={e=>setUpgradeModal({...upgradeModal, unit_price_adjustment:e.target.value})} className="w-full border-2 border-gray-200 p-3 rounded-xl font-bold" />
                              </div>
                            )}
                            {upgradeModal.selectedItem.upgrade_effect_type === 'replace' && (
                              <div>
                                <label className="block text-xs font-bold text-rose-600 mb-2">人工门板面积 (㎡，选填)</label>
                                <input type="number" placeholder="默认用系统柜体投影" value={upgradeModal.manual_door_area} onChange={e=>setUpgradeModal({...upgradeModal, manual_door_area:e.target.value})} className="w-full border-2 border-rose-200 p-3 rounded-xl font-bold bg-rose-50" />
                              </div>
                            )}
                          </div>
                          
                          <div>
                            <label className="block text-xs font-bold text-gray-600 mb-2">特殊说明</label>
                            <textarea value={upgradeModal.inputRemark} onChange={e=>setUpgradeModal({...upgradeModal, inputRemark:e.target.value})} className="w-full border-2 border-gray-200 p-3 rounded-xl text-sm resize-none" rows="3" />
                          </div>

                          {/* 【二级工艺独立输入框：安全闭合版】 */}
                          {(() => {
                            const relSubs = subUpgrades.filter(s => s.parent_upgrade_id === upgradeModal.selectedItem.id);
                            if (relSubs.length === 0) return null;
                            return (
                                <div className="mt-4 p-4 bg-blue-50/50 rounded-xl border border-blue-100 space-y-3">
                                    <div className="text-xs font-black text-blue-900 uppercase tracking-widest mb-2 border-b border-blue-200 pb-2">专属附属工艺 (独立计量)</div>
                                    {relSubs.map(sub => (
                                        <div key={sub.id} className="flex justify-between items-center gap-4">
                                            <div className="flex-1">
                                                <div className="text-sm font-bold text-gray-800">
                                                  {sub.name}
                                                  {sub.description && <span className="text-rose-500 ml-1 font-normal text-[10px]">（{sub.description}）</span>}
                                                </div>
                                                <div className="text-[10px] text-gray-500">单价: ¥{sub.unit_price}/{sub.unit} | 最低起算: <span className="font-bold text-blue-600">{sub.minimum_quantity || '无'}</span></div>
                                            </div>
                                            <div className="w-24 shrink-0">
                                                <label className="block text-[10px] font-bold text-blue-600 mb-1">数量设定</label>
                                                <input type="number" step="0.01" 
                                                       value={(upgradeModal.subInputs && upgradeModal.subInputs[sub.id]) || ''} 
                                                       onChange={e => setUpgradeModal({...upgradeModal, subInputs: {...(upgradeModal.subInputs || {}), [sub.id]: e.target.value}})} 
                                                       className="w-full border-2 border-blue-200 p-2 rounded-lg font-black text-sm text-center bg-white shadow-inner" />
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            );
                          })()}

                        </div>
                      );
                    })()}
                    
                    <button onClick={handleConfirmAddUpgrade} className="w-full bg-black text-white py-4 rounded-xl font-black mt-4 shrink-0">确认加入核算</button>
                  </div>
                ) : <div className="m-auto text-gray-400 font-bold">请在左侧选择工艺</div>}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderSalesWorkspace = () => {
  if (!activeCabinet && !activePanel) return null;
  const selectedCabinetMaterial = activeCabinet ? cabinets.find(m => m.id === activeCabinet.cabinet_mat_id) : null;
  const cabinetStructureType = selectedCabinetMaterial?.material_type || activeCabinet?.material_type || 'panel';
  const currentCalcs = activeCabinet
    ? calculateCabinetDetails(activeCabinet)
    : { qty: 0, calcMethod: '未计算', cabinetPortionTotal: 0, doorPortionTotal: 0, upgradePortionTotal: 0, baseTotal: 0, finalCabUnitPrice: 0, finalDoorUnitPrice: 0, calculatedUpgrades: [] };
    const countertopTotal = (countertop && countertop.enabled) ? (Number(countertop.subtotal) || 0) : 0;

    // 【新增】：拖拽结束处理逻辑
    const handleDragEnd = (event) => {
      const { active, over } = event;
      if (over && active.id !== over.id) {
        const oldIndex = quoteCabinets.findIndex(c => c.id === active.id);
        const newIndex = quoteCabinets.findIndex(c => c.id === over.id);
        
        // 执行物理位移
        const newList = arrayMove(quoteCabinets, oldIndex, newIndex);
        
        // 核心：强制重写排序权重（沿用之前约定的从 1 开始的顺序）
        const orderedList = newList.map((item, index) => ({
          ...item,
          sort_order: index + 1 
        }));
        
        setQuoteCabinets(orderedList);
      }
    };
    // 【新增】：定制板件拖拽排序处理逻辑
    const handlePanelDragEnd = (event) => {
      const { active, over } = event;
      if (over && active.id !== over.id) {
        const oldIndex = quotePanels.findIndex(p => p.id === active.id);
        const newIndex = quotePanels.findIndex(p => p.id === over.id);
        const newList = arrayMove(quotePanels, oldIndex, newIndex).map((item, index) => ({
          ...item,
          sort_order: index + 1
        }));
        setQuotePanels(newList);
      }
    };

    // 【订单附加费用处理逻辑】
    const handleSaveSurcharge = () => {
      if (!surchargeModal.name) { toast.error('请输入费用名称'); return; }
      const newSurcharges = [...(quoteInfo.surcharges || [])];
      
      const payload = {
        id: surchargeModal.editId || 'sc-' + Date.now(),
        name: surchargeModal.name, calcType: surchargeModal.calcType,
        amount: surchargeModal.amount, qty: surchargeModal.qty, unit: surchargeModal.unit,
        percentage: surchargeModal.percentage, remark: surchargeModal.remark
      };

      if (surchargeModal.editId) {
        const idx = newSurcharges.findIndex(s => s.id === surchargeModal.editId);
        if (idx !== -1) newSurcharges[idx] = payload;
      } else {
        newSurcharges.push(payload);
      }
      setQuoteInfo({ ...quoteInfo, surcharges: newSurcharges });
      setSurchargeModal({ isOpen: false, editId: null, name: '', calcType: 'fixed', amount: '', qty: 1, unit: '项', percentage: '', remark: '' });
    };

    const removeSurcharge = (id) => {
      setQuoteInfo({ ...quoteInfo, surcharges: (quoteInfo.surcharges || []).filter(s => s.id !== id) });
    };

    // 重新计算底部实时的基础总价与附加总价（空间柜体 + 独立定制板件统一核算）
    const cabinetBusinessTotal = quoteCabinets.reduce((sum, cab) => {
      const cabBase = calculateCabinetDetails(cab).baseTotal;
      const cabCountertop = (cab.countertop && cab.countertop.enabled) ? (Number(cab.countertop.subtotal) || 0) : 0;
      return sum + cabBase + cabCountertop;
    }, 0);

    const panelBaseTotal = (quotePanels || []).reduce((sum, p) => sum + calculatePanelDetails(p).panelBaseCost, 0);
    const panelUpgradesTotal = (quotePanels || []).reduce((sum, p) => sum + calculatePanelDetails(p).panelUpgradeCost, 0);
    const panelBusinessTotal = panelBaseTotal + panelUpgradesTotal;

    const baseGrandTotal = cabinetBusinessTotal + panelBusinessTotal;
    const surchargesTotal = (quoteInfo.surcharges || []).reduce((sum, item) => sum + calculateSurchargeAmount(item, baseGrandTotal), 0);
    const grandTotal = baseGrandTotal + surchargesTotal; // 最终合并呈现
    // 【阶段C抽离】：订单附加费用复用片段（柜体模式在底部显示，板件模式在右栏显示，共用同一套全订单数据与算法）
    const surchargesSectionJSX = (
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-black/10">
        <div className="flex justify-between items-center border-b pb-4 mb-4">
          <h3 className="font-black text-gray-900">📦 订单附加费用</h3>
          <button onClick={() => setSurchargeModal({ ...surchargeModal, isOpen: true, editId: null })} className="bg-white border border-gray-200 text-gray-700 px-4 py-1.5 rounded-full text-sm font-bold shadow-sm hover:bg-gray-50">
            + 添加费用
          </button>
        </div>

        {(!quoteInfo.surcharges || quoteInfo.surcharges.length === 0) ? null : (
          <div className="space-y-3">
            {quoteInfo.surcharges.map(sc => (
              <div key={sc.id} className="bg-gray-50 border p-3 rounded-xl flex justify-between items-center hover:shadow-sm transition-shadow">
                <div>
                  <div className="font-bold text-sm text-gray-900">{sc.name}</div>
                  <div className="text-xs text-gray-500 mt-1">
                    {sc.calcType === 'fixed' && '固定金额'}
                    {sc.calcType === 'unit' && `${sc.qty} ${sc.unit} × ¥${sc.amount} / ${sc.unit}`}
                    {sc.calcType === 'percent' && `订单基础金额 × ${sc.percentage}%`}
                    {sc.remark && <span className="ml-2 pl-2 border-l border-gray-300 text-rose-600">备注: {sc.remark}</span>}
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-sm font-bold text-gray-900">¥{calculateSurchargeAmount(sc, baseGrandTotal).toFixed(2)}</div>
                  <div className="flex gap-1">
                    <button onClick={() => setSurchargeModal({ isOpen: true, editId: sc.id, name: sc.name, calcType: sc.calcType, amount: sc.amount, qty: sc.qty, unit: sc.unit, percentage: sc.percentage, remark: sc.remark })} className="text-blue-500 hover:text-blue-700 font-bold px-2">编辑</button>
                    <button onClick={() => removeSurcharge(sc.id)} className="text-gray-400 hover:text-rose-600 font-bold px-2">✕</button>
                  </div>
                </div>
              </div>
            ))}
            <div className="text-right pt-2 mt-2 border-t text-sm font-bold text-gray-900">附加费用合计 ¥{surchargesTotal.toFixed(2)}</div>
          </div>
        )}
      </div>
    );
    return (
      <div className="flex flex-col h-screen bg-gray-50 font-sans overflow-hidden">
        {renderUpgradeModal()}
        {renderCustomUpgradeModal()}
        {/* 订单附加费用 专属弹窗（提升至顶层，确保双模式均正常弹出） */}
        {surchargeModal.isOpen && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-6">
            <div className="bg-white rounded-3xl w-full max-w-md p-6 shadow-2xl flex flex-col">
              <h2 className="text-xl font-black mb-4">{surchargeModal.editId ? '📝 编辑附加费用' : '➕ 新增附加费用'} <span className="text-xs text-gray-400 font-normal ml-2">本费用应用于全单计算</span></h2>
              <div className="space-y-4">
                <div><label className="block text-xs font-bold text-gray-500 mb-1">费用名称</label><input required placeholder="例如：上楼费 / 搬运费 / 税费" value={surchargeModal.name} onChange={e=>setSurchargeModal({...surchargeModal, name: e.target.value})} className="w-full border-2 p-3 rounded-xl font-bold bg-gray-50 focus:bg-white" /></div>
                <div>
                  <label className="block text-xs font-bold text-gray-500 mb-1">计价方式</label>
                  <select value={surchargeModal.calcType} onChange={e=>setSurchargeModal({...surchargeModal, calcType: e.target.value})} className="w-full border-2 p-3 rounded-xl font-bold bg-gray-50 focus:bg-white">
                    <option value="fixed">固定金额</option>
                    <option value="unit">数量 × 单价</option>
                    <option value="percent">订单基础总额 × 百分比 (%)</option>
                  </select>
                </div>

                {surchargeModal.calcType === 'fixed' && (
                   <div><label className="block text-xs font-bold text-gray-500 mb-1">固定费用 (元)</label><input type="number" placeholder="输入金额" value={surchargeModal.amount} onChange={e=>setSurchargeModal({...surchargeModal, amount: e.target.value})} className="w-full border-2 p-3 rounded-xl font-black text-rose-600 bg-gray-50 focus:bg-white" /></div>
                )}
                {surchargeModal.calcType === 'unit' && (
                   <div className="grid grid-cols-3 gap-3">
                     <div><label className="block text-xs font-bold text-gray-500 mb-1">数量</label><input type="number" value={surchargeModal.qty} onChange={e=>setSurchargeModal({...surchargeModal, qty: e.target.value})} className="w-full border-2 p-3 rounded-xl font-black bg-gray-50 focus:bg-white" /></div>
                     <div><label className="block text-xs font-bold text-gray-500 mb-1">单位</label><input placeholder="次/项/车" value={surchargeModal.unit} onChange={e=>setSurchargeModal({...surchargeModal, unit: e.target.value})} className="w-full border-2 p-3 rounded-xl font-bold bg-gray-50 focus:bg-white" /></div>
                     <div><label className="block text-xs font-bold text-gray-500 mb-1">单价(元)</label><input type="number" value={surchargeModal.amount} onChange={e=>setSurchargeModal({...surchargeModal, amount: e.target.value})} className="w-full border-2 p-3 rounded-xl font-black text-rose-600 bg-gray-50 focus:bg-white" /></div>
                   </div>
                )}
                {surchargeModal.calcType === 'percent' && (
                   <div>
                     <label className="block text-xs font-bold text-gray-500 mb-1">税点 / 费率百分比 (%)</label>
                     <div className="flex items-center gap-2">
                       <input type="number" step="0.1" placeholder="如 3" value={surchargeModal.percentage} onChange={e=>setSurchargeModal({...surchargeModal, percentage: e.target.value})} className="w-full border-2 p-3 rounded-xl font-black text-rose-600 bg-gray-50 focus:bg-white" />
                       <span className="font-bold text-gray-400">%</span>
                     </div>
                     <div className="text-[10px] text-gray-400 mt-1">注：当前订单基础金额约 ¥{baseGrandTotal.toFixed(0)}</div>
                   </div>
                )}
                <div><label className="block text-xs font-bold text-gray-500 mb-1">备注说明 (可选)</label><input placeholder="特殊说明..." value={surchargeModal.remark} onChange={e=>setSurchargeModal({...surchargeModal, remark: e.target.value})} className="w-full border-2 p-3 rounded-xl font-bold bg-gray-50 focus:bg-white" /></div>
              </div>
              <div className="flex justify-end gap-3 mt-6">
                <button onClick={() => setSurchargeModal({...surchargeModal, isOpen: false})} className="bg-gray-100 text-gray-600 px-6 py-3 rounded-xl font-bold">取消</button>
                <button onClick={handleSaveSurcharge} className="flex-1 bg-black text-white px-6 py-3 rounded-xl font-bold shadow-lg">保存费用</button>
              </div>
            </div>
          </div>
        )}
        <div className="h-16 bg-white border-b border-gray-200 flex justify-between items-center px-6 shrink-0 shadow-sm z-20">
          <div className="flex items-center gap-6">
            <div className="font-black text-xl">NOEY<span className="font-light">QUOTATION</span></div>
            <div className="text-sm font-mono bg-gray-100 px-4 py-1 rounded-full font-bold">单号: {quoteInfo.quoteNo}</div>
            <div className="text-xs font-bold bg-amber-100 text-amber-700 px-3 py-1 rounded-full">● {quoteInfo.status}</div>
          </div>
        <div className="flex items-center gap-4">
            <button onClick={() => setCurrentView(salesOrigin)} className="text-sm text-gray-500 hover:text-black font-bold">
              ← 返回{salesOrigin === 'home' ? '首页' : '列表'}
            </button>
            <button onClick={handleSaveDraft} disabled={isLoading} className="bg-black text-white px-6 py-2 rounded-lg font-bold">💾 保存报价草稿</button>
          </div>
        </div>

        <div className="flex flex-1 overflow-hidden">
          {/* 左侧柜体列表 */}
          <div className="w-80 bg-white border-r border-gray-200 flex flex-col shrink-0 z-10 shadow-lg">
            <div className="p-4 border-b border-gray-100 bg-gray-50">
              <input value={quoteInfo.customerName} onChange={e=>setQuoteInfo({...quoteInfo, customerName:e.target.value})} placeholder="客户名称" className="w-full border border-gray-200 p-2 mb-2 rounded font-bold" />
              <input value={quoteInfo.customerPhone} onChange={e=>setQuoteInfo({...quoteInfo, customerPhone:e.target.value})} placeholder="联系电话" className="w-full border border-gray-200 p-2 mb-2 rounded font-bold" />
              <textarea value={quoteInfo.deliveryAddress} onChange={e=>setQuoteInfo({...quoteInfo, deliveryAddress:e.target.value})} placeholder="交付地址" className="w-full border border-gray-200 p-2 rounded text-sm resize-none" rows="2" />
            </div>
            <div className="flex-1 overflow-y-auto p-4 bg-gray-50/50">
              <div className="flex justify-between items-center mb-3">
                <span className="text-xs font-black text-gray-400">🗄️ 空间柜体</span>
                <button onClick={handleAddCabinet} className="text-xs font-bold text-blue-600 hover:text-blue-800">+ 新增</button>
              </div>
              <div className="space-y-3 relative">
              {quoteCabinets.length === 0 ? (
                <div className="text-center py-4 text-xs text-gray-400 border border-dashed border-gray-200 rounded-xl">暂无空间柜体</div>
              ) : (
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                  <SortableContext items={quoteCabinets.map(c => c.id)} strategy={verticalListSortingStrategy}>
                    {quoteCabinets.map((cab) => (
                      <SortableCabinetItem 
                        key={cab.id} 
                        cab={cab} 
                        isActive={activeMode === 'cabinet' && activeCabinetId === cab.id}
                        onActivate={() => { setActiveCabinetId(cab.id); setActiveMode('cabinet'); }}
                        onCopy={handleCopyCabinet}
                        onDelete={handleDeleteCabinet}
                      />
                    ))}
                  </SortableContext>
                </DndContext>
              )}
            </div>

            {/* 【新增】：左侧独立定制板件管理区 */}
            <div className="mt-6 pt-5 border-t border-gray-200">
              <div className="flex justify-between items-center mb-3">
                <span className="text-xs font-black text-gray-400">🪵 定制板件</span>
                <button onClick={handleAddPanel} className="text-xs font-bold text-blue-600 hover:text-blue-800">+ 新增</button>
              </div>
              <div className="space-y-3 relative">
                {quotePanels.length === 0 ? (
                  <div className="text-center py-4 text-xs text-gray-400 border border-dashed border-gray-200 rounded-xl">点击上方「+ 新增」添加板件</div>
                ) : (
                  <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handlePanelDragEnd}>
                    <SortableContext items={quotePanels.map(p => p.id)} strategy={verticalListSortingStrategy}>
                      {quotePanels.map((panel) => (
                        <SortablePanelItem
                          key={panel.id}
                          panel={panel}
                          isActive={activeMode === 'panel' && activePanelId === panel.id}
                          onActivate={() => { setActivePanelId(panel.id); setActiveMode('panel'); }}
                          onCopy={handleCopyPanel}
                          onDelete={handleDeletePanel}
                        />
                      ))}
                    </SortableContext>
                  </DndContext>
                )}
              </div>
            </div>
            </div>
          </div>

          {/* 右侧工作区：空间柜体沿用单栏滚动，定制板件启用三栏独立滚动 */}
          {activeMode === 'cabinet' && activeCabinet && (
            <div className="flex-1 overflow-y-auto p-8 bg-gray-100 pb-40">
              <div className="max-w-4xl mx-auto space-y-6">
              {/* 尺寸基础 */}
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-200">
                <div className="flex justify-between items-center mb-4 border-b pb-4"><h3 className="font-black text-gray-800">📐 基础尺寸</h3><div className="text-xs font-bold bg-gray-100 px-3 py-1 rounded-full">算法: {currentCalcs.calcMethod}</div></div>
                <div className="grid grid-cols-5 gap-4">
                  <div><label className="text-xs font-bold text-gray-500">空间</label><input value={activeCabinet.space} onChange={e=>updateActiveCabinet('space', e.target.value)} className="w-full border-2 p-2 rounded-lg font-bold mt-1 bg-gray-50 focus:bg-white" /></div>
                  <div><label className="text-xs font-bold text-gray-500">类型</label><input value={activeCabinet.cabinetType} onChange={e=>updateActiveCabinet('cabinetType', e.target.value)} className="w-full border-2 p-2 rounded-lg font-bold mt-1 bg-gray-50 focus:bg-white" /></div>
                  <div><label className="text-xs font-bold text-blue-600">宽 W(mm)</label><input type="number" value={activeCabinet.width} onChange={e=>updateActiveCabinet('width', e.target.value)} className="w-full border-2 border-blue-200 p-2 rounded-lg font-black mt-1" /></div>
                  <div><label className="text-xs font-bold text-blue-600">高 H(mm)</label><input type="number" value={activeCabinet.height} onChange={e=>updateActiveCabinet('height', e.target.value)} className="w-full border-2 border-blue-200 p-2 rounded-lg font-black mt-1" /></div>
                  <div><label className="text-xs font-bold text-blue-600">深 D(mm)</label><input type="number" value={activeCabinet.depth} onChange={e=>updateActiveCabinet('depth', e.target.value)} className="w-full border-2 border-blue-200 p-2 rounded-lg font-black mt-1" /></div>
                </div>
              </div>

              {/* 柜体选配 */}
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-200">
                <div className="flex justify-between items-end mb-4 border-b pb-4">
                  <h3 className="font-black flex items-center">
                    🗄️ 柜体选配
                    {/* 【第六步：标识当前结构】 */}
                    <span style={{ fontSize: 11, color: '#999', marginLeft: 10, fontWeight: 'normal' }} className="bg-gray-100 px-2 py-0.5 rounded">
                      {cabinetStructureType === 'stone' ? '🪨 石材柜' : '🪵 板式柜'}
                    </span>
                  </h3>
                  <div className="text-right text-xs font-bold text-gray-500 flex items-center gap-4">
                    <span>柜体基础: ¥{currentCalcs.baseCabinetCost?.toFixed(0) || 0}</span>
                    {currentCalcs.excessDepthFee > 0 && (
                      <span>深度调整: +¥{currentCalcs.excessDepthFee.toFixed(0)}</span>
                    )}
                    <span className="text-sm text-black bg-gray-100 px-3 py-1 rounded">小计: ¥{currentCalcs.cabinetPortionTotal.toFixed(0)}</span>
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-4 mb-4">
                  <div className="col-span-2">
                    <label className="text-xs font-bold text-gray-500">系统材料底价</label>
                    {/* 【第四步：石材柜强制启用台面】 */}
                    <select 
                      value={activeCabinet.cabinet_mat_id} 
                      onChange={e => {
                        const val = e.target.value;
                        const matDict = cabinets.find(m => String(m.id) === String(val));
                        const isStone = matDict?.material_type === 'stone';
                        setQuoteCabinets(prev => prev.map(c => c.id === activeCabinetId ? { 
                          ...c, 
                          cabinet_mat_id: val,
                          material_type: isStone ? 'stone' : 'panel',
                          // 如果选了石材，静默强制启用该柜体的台面模块
                          countertop: isStone ? { ...(c.countertop || DEFAULT_COUNTERTOP), enabled: true } : c.countertop
                        } : c));
                      }} 
                      className="w-full border-2 p-2 rounded-lg font-bold mt-1"
                    >
                      <option value="">-- 选择系统材料 --</option>
                      {cabinets.map(c => <option key={c.id} value={c.id}>{c.name} (¥{c.base_price})</option>)}
                    </select>
                  </div>
                  <div><label className="text-xs font-bold text-gray-500">指定品牌</label><input value={activeCabinet.snap_cabinet_brand} onChange={e=>updateActiveCabinet('snap_cabinet_brand', e.target.value)} className="w-full border-2 p-2 rounded-lg font-bold mt-1" /></div>
                  <div><label className="text-xs font-bold text-gray-500">指定颜色</label><input value={activeCabinet.snap_cabinet_color} onChange={e=>updateActiveCabinet('snap_cabinet_color', e.target.value)} className="w-full border-2 p-2 rounded-lg font-bold mt-1" /></div>
                </div>
                <div className="grid grid-cols-4 gap-4 mb-4">
                  <div><label className="text-xs font-bold text-gray-500">板材厚度(mm)</label><input type="number" value={activeCabinet.cabinet_thickness} onChange={e=>updateActiveCabinet('cabinet_thickness', e.target.value)} className="w-full border-2 p-2 rounded-lg font-bold mt-1" /></div>
                  <div>
                    <label className="text-xs font-bold text-gray-500">基础背板</label>
                    <select 
                      value={activeCabinet.snap_back_panel_spec || ''} 
                      onChange={e => updateActiveCabinet('snap_back_panel_spec', e.target.value)} 
                      className="w-full border-2 p-2 rounded-lg font-bold mt-1"
                    >
                      <option value="">无</option>
                      <option value="9mm标准">9mm标准</option>
                      <option value="18mm需升级">18mm需升级</option>
                    </select>
                  </div>
                  <div className="col-span-2"><label className="text-xs font-bold text-gray-500">选材备注</label><input placeholder="特殊说明、非标要求等" value={activeCabinet.cabinet_material_remark || ''} onChange={e=>updateActiveCabinet('cabinet_material_remark', e.target.value)} className="w-full border-2 p-2 rounded-lg font-bold mt-1 bg-gray-50 focus:bg-white transition-colors" /></div>
                </div>
                <div className="flex justify-between items-center bg-gray-50 p-4 rounded-xl border">
                  <div className="text-sm font-black text-gray-900">人工调价 (元/㎡)</div>
                  <div className="flex items-center gap-4">
                    <input type="number" placeholder="+0" value={activeCabinet.cabinet_unit_adjustment} onChange={e=>updateActiveCabinet('cabinet_unit_adjustment', e.target.value)} className="w-24 border-2 p-2 rounded-lg font-black text-center" />
                    <div className="text-right border-l pl-4"><div className="text-xs font-bold text-gray-500">最终单价快照</div><div className="text-xl font-black">¥{currentCalcs.finalCabUnitPrice}</div></div>
                  </div>
                </div>
              </div>

              {/* 门板选配 */}
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-200">
                <div className="flex justify-between items-center mb-4 border-b pb-4"><h3 className="font-black">🚪 门板选配</h3><div className="font-bold text-gray-500">门板核算: <span className="text-black ml-1">¥{currentCalcs.doorPortionTotal.toFixed(0)}</span></div></div>
                
                {/* 第一排：基础属性 (5列网格，底价占2列) */}
                <div className="grid grid-cols-5 gap-4 mb-4">
                  <div className="col-span-2">
                    <label className="text-xs font-bold text-gray-500">系统门板底价 (或敞开柜)</label>
                    <select 
                      value={activeCabinet.door_mat_id} 
                      onChange={e => {
                        const val = e.target.value;
                        const doorDict = doors.find(d => d.id === val);
                        setQuoteCabinets(prev => prev.map(c => c.id === activeCabinetId ? { ...c, door_mat_id: val, snap_door_surface_finish: doorDict ? (doorDict.surface_finish || '') : '' } : c));
                      }} 
                      className="w-full border-2 p-2 rounded-lg font-bold mt-1"
                    >
                      <option value="">-- 无门板敞开柜 --</option>
                      {doors.map(d => <option key={d.id} value={d.id}>{d.name} (¥{d.base_price})</option>)}
                    </select>
                  </div>
                  <div><label className="text-xs font-bold text-blue-600">表面工艺(可改)</label><input value={activeCabinet.snap_door_surface_finish || ''} onChange={e=>updateActiveCabinet('snap_door_surface_finish', e.target.value)} placeholder="如:肤感膜" className="w-full border-2 border-blue-100 p-2 rounded-lg font-bold mt-1 bg-blue-50 focus:bg-white" /></div>
                  <div><label className="text-xs font-bold text-gray-500">指定品牌</label><input value={activeCabinet.snap_door_brand || ''} onChange={e=>updateActiveCabinet('snap_door_brand', e.target.value)} className="w-full border-2 p-2 rounded-lg font-bold mt-1" /></div>
                  <div><label className="text-xs font-bold text-gray-500">指定颜色</label><input value={activeCabinet.snap_door_color || ''} onChange={e=>updateActiveCabinet('snap_door_color', e.target.value)} className="w-full border-2 p-2 rounded-lg font-bold mt-1" /></div>
                </div>

                {/* 第二排：选材备注 (单列占满) */}
                <div className="mb-4">
                  <label className="text-xs font-bold text-gray-500">选材备注</label>
                  <input value={activeCabinet.door_material_remark || ''} onChange={e=>updateActiveCabinet('door_material_remark', e.target.value)} placeholder="特殊说明、非标要求等" className="w-full border-2 p-2 rounded-lg font-bold mt-1 bg-gray-50 focus:bg-white transition-colors" />
                </div>

                {/* 第三排：人工调价 */}
                <div className="flex justify-between items-center bg-gray-50 p-4 rounded-xl border">
                  <div className="text-sm font-black text-gray-900">人工调价 (元/㎡)</div>
                  <div className="flex items-center gap-4">
                    <input type="number" placeholder="+0" value={activeCabinet.door_unit_adjustment || ''} onChange={e=>updateActiveCabinet('door_unit_adjustment', e.target.value)} className="w-24 border-2 p-2 rounded-lg font-black text-center" />
                    <div className="text-right border-l pl-4"><div className="text-xs font-bold text-gray-500">最终单价快照</div><div className="text-xl font-black">¥{currentCalcs.finalDoorUnitPrice}</div></div>
                  </div>
                </div>
              </div>

              {/* 【新增/修复】：台面配置 (Countertop) 状态并轨至 quoteCabinets */}
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-200 mb-6 mt-6">
                <div className="flex justify-between items-center mb-4 border-b pb-4">
                  <h3 className="font-black text-gray-800">🪨 台面配置</h3>
                  <div className="flex items-center gap-2">
                    {/* 【第五步：禁止石材柜关闭台面】 */}
                    <input 
                      type="checkbox" 
                      checked={cabinetStructureType === 'stone' ? true : (activeCabinet.countertop?.enabled || false)} 
                      disabled={cabinetStructureType === 'stone'}
                      onChange={e => {
                        setQuoteCabinets(prev => prev.map(c => c.id === activeCabinetId ? {
                          ...c, countertop: { ...(c.countertop || DEFAULT_COUNTERTOP), enabled: e.target.checked }
                        } : c));
                      }} 
                      className="w-5 h-5 accent-black cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed" 
                    />
                    <span className="text-sm font-bold text-gray-700">
                       启用台面 {cabinetStructureType === 'stone' && <span className="text-rose-500 text-xs ml-1">(石材柜必填)</span>}
                    </span>
                  </div>
                </div>
                
                {/* 【第三步：控制 UI 显示逻辑，石材柜强制展开】 */}
                {(cabinetStructureType === 'stone' || activeCabinet.countertop?.enabled) && (() => {
                   const activeCT = activeCabinet.countertop || DEFAULT_COUNTERTOP;
                   
                   // 【核心重构】：拦截所有更新，集中计算台面总计，绝对防止覆盖与错漏
                   const updateCT = (updates) => {
                     setQuoteCabinets(prev => prev.map(c => {
                       if (c.id !== activeCabinetId) return c;
                       const newCT = { ...c.countertop, ...updates };
                       
                       // 自动计价引擎：基准费 + 人工调价 + 所有特殊工艺费
                       const basePrice = (parseFloat(newCT.quantity) || 0) * (parseFloat(newCT.unitPrice || newCT.unit_price) || 0) + (parseFloat(newCT.adjustment) || 0);
                       const specialPrice = (newCT.specialItems || []).reduce((sum, sp) => sum + ((parseFloat(sp.quantity) || 0) * (parseFloat(sp.unitPrice) || 0)), 0);
                       
                       newCT.subtotal = basePrice + specialPrice;
                       return { ...c, countertop: newCT };
                     }));
                   };

                   return (
                     <div className="space-y-4 pt-2">
                        {/* 基础网格保持不变 */}
                        <div className="grid grid-cols-5 gap-4">
                           <div>
                             <label className="text-xs font-bold text-gray-500">材料</label>
                             <select value={activeCT.material} onChange={e => updateCT({ material: e.target.value })} className="w-full border-2 p-2 rounded-lg font-bold mt-1">
                                <option value="">--选择材料--</option><option>石英石</option><option>岩板</option><option>人造石</option><option>大理石</option>
                             </select>
                           </div>
                           <div>
                             <label className="text-xs font-bold text-blue-600">子类型(系统库)</label>
                             <select 
                               value={countertopItems.find(m => m.name === activeCT.type)?.id || ''} 
                               onChange={e => {
                                 const selected = countertopItems.find(m => String(m.id) === String(e.target.value));
                                 if (selected) {
                                   updateCT({ 
                                     material: selected.material_type, type: selected.name, 
                                     brand: selected.brand || '', thickness: selected.thickness || '',
                                     unit: selected.unit || 'm', unitPrice: parseFloat(selected.unit_price) || 0, unit_price: parseFloat(selected.unit_price) || 0
                                   });
                                 }
                               }} 
                               className="w-full border-2 border-blue-200 bg-blue-50 p-2 rounded-lg font-bold mt-1"
                             >
                                <option value="">--自填或选择--</option>
                                {countertopItems.filter(m => m.material_type === activeCT.material).map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                             </select>
                           </div>
                           <div><label className="text-xs font-bold text-gray-500">型号</label><input value={activeCT.model || ''} onChange={e => updateCT({ model: e.target.value })} placeholder="输入型号" className="w-full border-2 p-2 rounded-lg font-bold mt-1" /></div>
                           <div><label className="text-xs font-bold text-gray-500">品牌</label><input value={activeCT.brand || ''} onChange={e => updateCT({ brand: e.target.value })} className="w-full border-2 p-2 rounded-lg font-bold mt-1" /></div>
                           <div><label className="text-xs font-bold text-gray-500">厚度</label><input value={activeCT.thickness || ''} onChange={e => updateCT({ thickness: e.target.value })} className="w-full border-2 p-2 rounded-lg font-bold mt-1" /></div>
                        </div>

                        {/* 计价网格简化了OnChange，交给 updateCT 自动核算 */}
                        <div className="grid grid-cols-5 gap-4 bg-gray-50 p-4 rounded-xl border border-gray-100">
                           <div><label className="text-xs font-bold text-gray-500">计价单位</label><select value={activeCT.unit} onChange={e => updateCT({ unit: e.target.value })} className="w-full border-2 p-2 rounded-lg font-bold mt-1"><option value="m">m (延米)</option><option value="㎡">㎡</option></select></div>
                           <div>
                             <label className="text-xs font-bold text-gray-500">数量</label>
                             <input 
                               type="number" 
                               disabled={cabinetStructureType === 'stone'}
                               value={cabinetStructureType === 'stone' ? (parseFloat(activeCabinet.width) / 1000 || 0) : activeCT.quantity} 
                               onChange={e => {
                                  const qty = parseFloat(e.target.value) || 0;
                                  const price = parseFloat(activeCT.unitPrice || activeCT.unit_price) || 0;
                                  const adj = parseFloat(activeCT.adjustment) || 0;
                                  updateCT({ quantity: e.target.value, subtotal: (qty * price) + adj });
                               }} 
                               className="w-full border-2 p-2 rounded-lg font-black mt-1 disabled:opacity-50 disabled:bg-gray-100 disabled:cursor-not-allowed" 
                             />
                           </div>
                           <div><label className="text-xs font-bold text-gray-500">单价</label><input type="number" value={activeCT.unitPrice || activeCT.unit_price} onChange={e => updateCT({ unitPrice: e.target.value, unit_price: e.target.value })} className="w-full border-2 p-2 rounded-lg font-black mt-1" /></div>
                           <div><label className="text-xs font-bold text-blue-600">人工调价 (±)</label><input type="number" value={activeCT.adjustment} onChange={e => updateCT({ adjustment: e.target.value })} placeholder="如: -100" className="w-full border-2 border-blue-200 bg-blue-50 p-2 rounded-lg font-black mt-1" /></div>
                           <div>
                             <label className="text-xs font-bold text-gray-500">台面合计 (含工艺)</label>
                             <div className="w-full bg-white border-2 border-transparent p-2 rounded-lg font-black text-rose-600 mt-1">¥ {Number(activeCT.subtotal || 0).toFixed(2)}</div>
                           </div>
                        </div>

                        <div>
                           <label className="text-xs font-bold text-gray-500">材料备注 (可选)</label>
                           <textarea value={activeCT.remark} onChange={e => updateCT({ remark: e.target.value })} placeholder="台面材料特殊备注..." className="w-full border-2 p-2 rounded-lg font-bold mt-1 text-sm resize-none bg-gray-50 focus:bg-white" rows="2" />
                        </div>

                        {/* 【新增】：特殊工艺费 UI (紧凑列表) */}
                        <div className="border-t border-gray-200 pt-4 mt-2">
                          <div className="flex justify-between items-center mb-3">
                            <h4 className="text-xs font-black text-gray-800">✨ 特殊工艺费</h4>
                            <button onClick={() => {
                               const newItem = { id: Date.now(), name: '', unit: '个', quantity: 1, unitPrice: 0, remark: '' };
                               updateCT({ specialItems: [...(activeCT.specialItems || []), newItem] });
                            }} className="text-xs font-bold text-blue-600 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-full transition-colors">+ 添加特殊工艺</button>
                          </div>
                          <div className="space-y-2">
                            {(activeCT.specialItems || []).map((item, idx) => (
                              <div key={item.id || idx} className="flex items-center gap-2 bg-gray-50 p-2 rounded-lg border border-gray-100">
                                <input placeholder="工艺名称 (如:开孔)" value={item.name} onChange={e => {
                                   const newItems = [...activeCT.specialItems]; newItems[idx].name = e.target.value; updateCT({ specialItems: newItems });
                                }} className="w-1/4 border border-gray-200 p-1.5 rounded text-xs font-bold bg-white" />
                                <input placeholder="数量" type="number" value={item.quantity} onChange={e => {
                                   const newItems = [...activeCT.specialItems]; newItems[idx].quantity = e.target.value; updateCT({ specialItems: newItems });
                                }} className="w-16 border border-gray-200 p-1.5 rounded text-xs font-black text-center bg-white" />
                                <input placeholder="单位" value={item.unit} onChange={e => {
                                   const newItems = [...activeCT.specialItems]; newItems[idx].unit = e.target.value; updateCT({ specialItems: newItems });
                                }} className="w-12 border border-gray-200 p-1.5 rounded text-xs text-center bg-white" />
                                <input placeholder="单价" type="number" value={item.unitPrice} onChange={e => {
                                   const newItems = [...activeCT.specialItems]; newItems[idx].unitPrice = e.target.value; updateCT({ specialItems: newItems });
                                }} className="w-20 border border-gray-200 p-1.5 rounded text-xs font-black text-rose-600 bg-white" />
                                <input placeholder="备注(可选)" value={item.remark} onChange={e => {
                                   const newItems = [...activeCT.specialItems]; newItems[idx].remark = e.target.value; updateCT({ specialItems: newItems });
                                }} className="flex-1 border border-gray-200 p-1.5 rounded text-xs bg-white" />
                                <div className="w-16 text-right font-black text-xs text-rose-600">
                                   ¥{((parseFloat(item.quantity)||0) * (parseFloat(item.unitPrice)||0)).toFixed(0)}
                                </div>
                                <button onClick={() => {
                                   const newItems = activeCT.specialItems.filter((_, i) => i !== idx); updateCT({ specialItems: newItems });
                                }} className="text-gray-400 hover:text-rose-600 px-1 font-bold">✕</button>
                              </div>
                            ))}
                          </div>
                        </div>
                     </div>
                   );
                })()}
              </div>
  
              {/* 升级工艺引擎 (支持拖拽与临时增项) */}
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-black/10">
                <div className="flex justify-between items-center mb-4 border-b pb-4">
                  <h3 className="font-black text-gray-900">✨ 局部升级与工艺</h3>
                  <div className="flex items-center gap-2">
                    {/* 【新增】：临时增项按钮 */}
                    <button onClick={() => setCustomUpgradeModal({...customUpgradeModal, isOpen: true})} className="bg-white border border-gray-200 text-gray-700 px-4 py-1.5 rounded-full text-sm font-bold shadow-sm hover:bg-gray-50">+ 新增临时项</button>
                    <button onClick={() => setUpgradeModal({...upgradeModal, isOpen: true})} className="bg-black text-white px-4 py-1.5 rounded-full text-sm font-bold shadow">+ 添加标准工艺</button>
                  </div>
                </div>
                
                {(!activeCabinet.upgrades || activeCabinet.upgrades.length === 0) ? (
                   <div className="py-8 text-center text-gray-400 font-bold border-2 border-dashed rounded-xl">尚未添加任何工艺项</div>
                ) : (
                  <div className="space-y-3 relative">
                    <DndContext 
                      sensors={sensors} 
                      collisionDetection={closestCenter} 
                      onDragEnd={(event) => {
                        const { active, over } = event;
                        if (over && active.id !== over.id) {
                          const oldIndex = activeCabinet.upgrades.findIndex(u => u.id === active.id);
                          const newIndex = activeCabinet.upgrades.findIndex(u => u.id === over.id);
                          const newList = arrayMove(activeCabinet.upgrades, oldIndex, newIndex);
                          // 强制写入最新排序号
                          const orderedList = newList.map((item, index) => ({ ...item, sort_order: index }));
                          updateActiveCabinet('upgrades', orderedList);
                        }
                      }}
                    >
                      <SortableContext items={(activeCabinet.upgrades || []).map(u => u.id)} strategy={verticalListSortingStrategy}>
                        {(activeCabinet.upgrades || []).map(upg => {
                          const calced = currentCalcs.calculatedUpgrades.find(u => u.id === upg.id) || { calculatedQty: 0, finalAmount: 0, snap_base_door_price: 0 };
                          return <SortableUpgradeItem key={upg.id} upg={upg} calced={calced} onRemove={handleRemoveUpgrade} />;
                        })}
                      </SortableContext>
                    </DndContext>
                    
                    <div className="text-right pt-2 mt-2 border-t font-black text-rose-600">工艺小计 ¥{currentCalcs.upgradePortionTotal.toFixed(0)}</div>
                  </div>
                )}
              </div>
              {surchargesSectionJSX}
              </div>
            </div>
          )}

          {activeMode === 'panel' && activePanel && (() => {
            const currentPanelCalcs = calculatePanelDetails(activePanel);
            const panelFinalUnitPrice = currentPanelCalcs.finalUnitPrice;
            return (
              <div className="flex-1 flex flex-col xl:flex-row overflow-y-auto xl:overflow-hidden bg-gray-100">
                {/* 区域 B：中间当前板件编辑区（约 55%，桌面端独立垂直滚动） */}
                <div className="w-full xl:w-[55%] min-w-0 xl:h-full xl:overflow-y-auto p-6 pb-8 xl:pb-36 space-y-6">
                  {/* 1. 板件基础尺寸与属性 */}
                  <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-200">
                    <div className="flex justify-between items-center mb-4 border-b pb-4">
                      <h3 className="font-black text-gray-800">🪵 定制板件基础信息</h3>
                      <div className="flex items-center gap-2 text-xs font-bold text-gray-600">
                        <span>最低计价面积</span>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={activePanel.snap_min_area ?? (rules.panel_min_area ?? 0.1)}
                          onChange={e => updateActivePanel('snap_min_area', e.target.value)}
                          className="w-20 border-2 border-blue-200 bg-blue-50 focus:bg-white px-2 py-1 rounded-lg font-black text-center text-gray-900 outline-none focus:border-blue-400 transition-colors"
                        />
                        <span className="text-gray-500">㎡/块</span>
                      </div>
                    </div>
                    <div className="grid grid-cols-5 gap-4">
                      <div className="col-span-2">
                        <label className="text-xs font-bold text-gray-500">板件名称 / 类型</label>
                        <input
                          placeholder="如: 衣柜门板 / 装饰补板"
                          value={activePanel.name || ''}
                          onChange={e => updateActivePanel('name', e.target.value)}
                          className="w-full border-2 p-2 rounded-lg font-bold mt-1 bg-gray-50 focus:bg-white"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-bold text-blue-600">宽 W(mm)</label>
                        <input
                          type="number"
                          placeholder="0"
                          value={activePanel.width}
                          onChange={e => updateActivePanel('width', e.target.value)}
                          className="w-full border-2 border-blue-200 p-2 rounded-lg font-black mt-1"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-bold text-blue-600">高 H(mm)</label>
                        <input
                          type="number"
                          placeholder="0"
                          value={activePanel.height}
                          onChange={e => updateActivePanel('height', e.target.value)}
                          className="w-full border-2 border-blue-200 p-2 rounded-lg font-black mt-1"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-bold text-blue-600">数量 (块)</label>
                        <input
                          type="number"
                          min="1"
                          value={activePanel.qty}
                          onChange={e => updateActivePanel('qty', e.target.value)}
                          className="w-full border-2 border-blue-200 p-2 rounded-lg font-black mt-1"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-5 gap-4 mt-4">
                      <div className="col-span-2">
                        <label className="text-xs font-bold text-gray-500">开门方向（手动选择）</label>
                        <select
                          value={activePanel.open_direction || ''}
                          onChange={e => updateActivePanel('open_direction', e.target.value)}
                          className="w-full border-2 p-2 rounded-lg font-bold mt-1 bg-gray-50 focus:bg-white"
                        >
                          <option value="">空白（装饰板/补板等）</option>
                          <option value="左开">左开</option>
                          <option value="右开">右开</option>
                          <option value="对开">对开</option>
                        </select>
                      </div>
                    </div>
                  {/* 【新增】：当前板件实时面积与基础费用核算条 */}
                    <div className="mt-4 pt-3 border-t border-gray-100 flex flex-wrap justify-between items-center text-xs bg-gray-50 px-4 py-2.5 rounded-xl">
                      <div className="flex flex-wrap gap-4 text-gray-600 font-bold">
                        <span>单块实际: <strong className="text-gray-900">{currentPanelCalcs.singleActualArea.toFixed(4)} ㎡</strong></span>
                        <span>单块计价: <strong className="text-emerald-700">{currentPanelCalcs.singleBillableArea.toFixed(4)} ㎡</strong></span>
                        <span>总计价面积: <strong className="text-black">{currentPanelCalcs.totalBillableArea.toFixed(3)} ㎡</strong></span>
                      </div>
                      <div className="font-black text-sm text-gray-900">
                        板件基础小计: <span className="text-rose-600 ml-1">¥{currentPanelCalcs.panelBaseCost.toFixed(2)}</span>
                      </div>
                    </div>          
                  </div>
            
                  {/* 2. 板件材料选配（完全复用现有门板基础库 doors） */}
                  <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-200">
                    <div className="flex justify-between items-center mb-4 border-b pb-4">
                      <h3 className="font-black">🚪 板件材料选配</h3>
                      <div className="text-xs font-bold text-gray-500">
                        系统底价快照: <span className="text-black font-black ml-1">¥{Number(activePanel.snap_door_base_price || 0)} / ㎡</span>
                      </div>
                    </div>
            
                    <div className="grid grid-cols-5 gap-4 mb-4">
                      <div className="col-span-2">
                        <label className="text-xs font-bold text-gray-500">系统门板材料</label>
                        <select
                          value={activePanel.door_mat_id || ''}
                          onChange={e => {
                            const val = e.target.value;
                            const doorDict = doors.find(d => String(d.id) === String(val));
                            setQuotePanels(prev => prev.map(p => p.id === activePanelId ? {
                              ...p,
                              door_mat_id: val,
                              snap_door_name: doorDict ? doorDict.name : '',
                              snap_door_base_price: doorDict ? (parseFloat(doorDict.base_price) || 0) : 0,
                              snap_door_surface_finish: doorDict ? (doorDict.surface_finish || '') : ''
                            } : p));
                          }}
                          className="w-full border-2 p-2 rounded-lg font-bold mt-1"
                        >
                          <option value="">-- 选择门板材料 --</option>
                          {doors.map(d => <option key={d.id} value={d.id}>{d.name} (¥{d.base_price})</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="text-xs font-bold text-blue-600">表面工艺(可改)</label>
                        <input
                          value={activePanel.snap_door_surface_finish || ''}
                          onChange={e => updateActivePanel('snap_door_surface_finish', e.target.value)}
                          placeholder="如: 肤感膜"
                          className="w-full border-2 border-blue-100 p-2 rounded-lg font-bold mt-1 bg-blue-50 focus:bg-white"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-bold text-gray-500">指定品牌</label>
                        <input
                          value={activePanel.snap_door_brand || ''}
                          onChange={e => updateActivePanel('snap_door_brand', e.target.value)}
                          className="w-full border-2 p-2 rounded-lg font-bold mt-1"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-bold text-gray-500">指定颜色</label>
                        <input
                          value={activePanel.snap_door_color || ''}
                          onChange={e => updateActivePanel('snap_door_color', e.target.value)}
                          className="w-full border-2 p-2 rounded-lg font-bold mt-1"
                        />
                      </div>
                    </div>
            
                    <div className="mb-4">
                      <label className="text-xs font-bold text-gray-500">板件备注</label>
                      <input
                        value={activePanel.remark || ''}
                        onChange={e => updateActivePanel('remark', e.target.value)}
                        placeholder="特殊说明、开孔/拉手位置要求等"
                        className="w-full border-2 p-2 rounded-lg font-bold mt-1 bg-gray-50 focus:bg-white transition-colors"
                      />
                    </div>
            
                    <div className="flex justify-between items-center bg-gray-50 p-4 rounded-xl border">
                      <div className="text-sm font-black text-gray-900">人工调价 (元/㎡)</div>
                      <div className="flex items-center gap-4">
                        <input
                          type="number"
                          placeholder="+0"
                          value={activePanel.door_unit_adjustment || ''}
                          onChange={e => updateActivePanel('door_unit_adjustment', e.target.value)}
                          className="w-24 border-2 p-2 rounded-lg font-black text-center"
                        />
                        <div className="text-right border-l pl-4">
                          <div className="text-xs font-bold text-gray-500">最终单价快照</div>
                          <div className="text-xl font-black">¥{panelFinalUnitPrice}</div>
                        </div>
                      </div>
                    </div>
                  </div>
            
                  {/* 3. 板件专属局部升级与工艺（复用现有弹窗与拖拽组件） */}
                  <div className="bg-white p-6 rounded-2xl shadow-sm border border-black/10">
                    <div className="flex justify-between items-center mb-4 border-b pb-4">
                      <h3 className="font-black text-gray-900">✨ 局部升级与工艺（当前板件）</h3>
                      <div className="flex items-center gap-2">
                        <button onClick={() => setCustomUpgradeModal({ ...customUpgradeModal, isOpen: true })} className="bg-white border border-gray-200 text-gray-700 px-4 py-1.5 rounded-full text-sm font-bold shadow-sm hover:bg-gray-50">+ 新增临时项</button>
                        <button onClick={() => setUpgradeModal({ ...upgradeModal, isOpen: true })} className="bg-black text-white px-4 py-1.5 rounded-full text-sm font-bold shadow">+ 添加标准工艺</button>
                      </div>
                    </div>
            
                    {(!activePanel.upgrades || activePanel.upgrades.length === 0) ? (
                      <div className="py-8 text-center text-gray-400 font-bold border-2 border-dashed rounded-xl">尚未为当前板件添加任何工艺项</div>
                    ) : (
                      <div className="space-y-3 relative">
                        <DndContext
                          sensors={sensors}
                          collisionDetection={closestCenter}
                          onDragEnd={(event) => {
                            const { active, over } = event;
                            if (over && active.id !== over.id) {
                              const oldIndex = activePanel.upgrades.findIndex(u => u.id === active.id);
                              const newIndex = activePanel.upgrades.findIndex(u => u.id === over.id);
                              const newList = arrayMove(activePanel.upgrades, oldIndex, newIndex).map((item, index) => ({ ...item, sort_order: index }));
                              updateActivePanel('upgrades', newList);
                            }
                          }}
                        >
                          <SortableContext items={(activePanel.upgrades || []).map(u => u.id)} strategy={verticalListSortingStrategy}>
                            {(activePanel.upgrades || []).map(upg => {
                              const calced = currentPanelCalcs.calculatedUpgrades.find(u => u.id === upg.id) || { calculatedQty: 0, finalAmount: 0, snap_base_door_price: 0 };
                              return <SortableUpgradeItem key={upg.id} upg={upg} calced={calced} onRemove={handleRemovePanelUpgrade} />;
                            })}
                          </SortableContext>
                        </DndContext>
                        <div className="text-right pt-2 mt-2 border-t font-black text-rose-600">
                          当前板件工艺小计 ¥{currentPanelCalcs.panelUpgradeCost.toFixed(2)}
                        </div>
                      </div>
                    )}
                  </div>
                  </div>

                {/* 区域 C：右侧全订单费用汇总区（约 45%，桌面端独立垂直滚动） */}
                <div className="w-full xl:w-[45%] min-w-0 xl:h-full xl:overflow-y-auto p-6 pb-36 xl:border-l border-gray-200 bg-gray-50/70 space-y-5">
                {/* 4. 【阶段D精修】：右侧订单费用汇总（①板件费用汇总 ②升级工艺汇总 ③定制板件总计，下方紧接④订单附加费用） */}
                 {(() => {
                   const panelRows = quotePanels.map((p, idx) => {
                     const calc = calculatePanelDetails(p);
                     return { panel: p, calc, seq: idx + 1 };
                   });
                   const totalPanelQty = panelRows.reduce((sum, r) => sum + (Number(r.calc.qty) || 0), 0);
                   const totalPanelArea = panelRows.reduce((sum, r) => sum + (Number(r.calc.totalBillableArea) || 0), 0);
                   const allPanelsBaseTotal = panelRows.reduce((sum, r) => sum + (Number(r.calc.panelBaseCost) || 0), 0);
        
                   const mergedPanelUpgrades = aggregatePanelUpgrades(quotePanels);
                   const allPanelsUpgradesTotal = mergedPanelUpgrades.reduce((sum, u) => sum + (Number(u.totalAmount) || 0), 0);
                   const allPanelsCombinedTotal = allPanelsBaseTotal + allPanelsUpgradesTotal;
        
                   return (
                     <>
                       {/* ① 定制板件费用汇总 */}
                       <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                         <div className="px-5 py-3.5 border-b border-gray-800 flex justify-between items-center bg-gray-900">
                          <h3 className="font-black text-sm text-white">定制板件费用汇总</h3>
                          <span className="text-xs text-gray-300 font-bold">共 {quotePanels.length} 项 · 点击行可编辑</span>
                        </div>
        
                         <div className="overflow-x-auto">
                           <table className="w-full text-left border-collapse text-xs">
                             <thead>
                               <tr className="bg-gray-50 border-b border-gray-200 text-gray-500 font-bold">
                                 <th className="py-2.5 px-2.5 w-10 text-left whitespace-nowrap">序号</th>
                                 <th className="py-2.5 px-2.5 whitespace-nowrap">项目 / 尺寸</th>
                                 <th className="py-2.5 px-2 text-center whitespace-nowrap">开门方向</th>
                                 <th className="py-2.5 px-2.5 whitespace-nowrap">材料</th>
                                 <th className="py-2.5 px-2.5 text-right whitespace-nowrap">计价面积</th>
                                 <th className="py-2.5 px-2.5 text-right whitespace-nowrap">单价</th>
                                 <th className="py-2.5 px-2 text-right whitespace-nowrap">数量</th>
                                 <th className="py-2.5 px-2.5 text-right whitespace-nowrap">小计</th>
                               </tr>
                             </thead>
                             <tbody className="divide-y divide-gray-100">
                               {panelRows.map(({ panel, calc, seq }) => {
                                 const isSelected = panel.id === activePanelId;
                                 return (
                                   <tr
                                     key={panel.id}
                                     onClick={() => { setActivePanelId(panel.id); setActiveMode('panel'); }}
                                     className={`cursor-pointer transition-colors ${isSelected ? 'bg-blue-50/70' : 'hover:bg-gray-50'}`}
                                   >
                                     <td className="py-2.5 px-2.5 text-left">
                                       <span className={`inline-block font-mono font-black px-1.5 py-0.5 rounded text-[11px] ${isSelected ? 'bg-black text-white' : 'bg-gray-100 text-gray-600'}`}>
                                         {seq}
                                       </span>
                                     </td>
                                     <td className="py-2.5 px-2.5">
                                       <div className="font-bold text-gray-900">{panel.name || '未命名板件'}</div>
                                       <div className="text-[11px] font-mono text-gray-400 whitespace-nowrap">
                                         {panel.width || 0} × {panel.height || 0}
                                         {panel.remark && <span className="font-sans text-rose-500 ml-1.5">({panel.remark})</span>}
                                       </div>
                                     </td>
                                     <td className="py-2.5 px-2 text-center font-bold text-gray-700 whitespace-nowrap">
                                       {panel.open_direction || '-'}
                                     </td>
                                     <td className="py-2.5 px-2.5">
                                       <div className="font-bold text-gray-800">{panel.snap_door_name || <span className="text-gray-400 font-normal">未选材料</span>}</div>
                                       {panel.snap_door_surface_finish && (
                                         <div className="text-[10px] text-gray-400">{panel.snap_door_surface_finish}</div>
                                       )}
                                     </td>
                                     <td className="py-2.5 px-2.5 text-right font-mono font-bold text-gray-800 whitespace-nowrap">
                                       {calc.totalBillableArea.toFixed(3)}㎡
                                     </td>
                                     <td className="py-2.5 px-2.5 text-right font-mono font-bold text-gray-700 whitespace-nowrap">
                                       ¥{calc.finalUnitPrice.toFixed(0)}
                                     </td>
                                     <td className="py-2.5 px-2 text-right font-mono font-bold text-gray-900 whitespace-nowrap">
                                       {calc.qty}
                                     </td>
                                     <td className="py-2.5 px-2.5 text-right font-mono font-black text-gray-900 whitespace-nowrap">
                                       ¥{calc.panelBaseCost.toFixed(2)}
                                     </td>
                                   </tr>
                                 );
                               })}
                             </tbody>
                             <tfoot>
                               <tr className="bg-gray-50 border-t-2 border-gray-200 font-black text-gray-900">
                                 <td className="py-3 px-2.5 text-left whitespace-nowrap">合计</td>
                                 <td colSpan="3" className="py-3 px-2.5"></td>
                                 <td className="py-3 px-2.5 text-right font-mono whitespace-nowrap">{totalPanelArea.toFixed(3)}㎡</td>
                                 <td className="py-3 px-2.5"></td>
                                 <td className="py-3 px-2 text-right font-mono whitespace-nowrap">{totalPanelQty}</td>
                                 <td className="py-3 px-2.5 text-right font-mono whitespace-nowrap">¥{allPanelsBaseTotal.toFixed(2)}</td>
                               </tr>
                             </tfoot>
                           </table>
                         </div>
                       </div>
        
                       {/* ② 升级工艺与五金汇总（所有板件均无工艺时自动隐藏） */}
                       {mergedPanelUpgrades.length > 0 && (
                         <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                           <div className="px-5 py-3.5 border-b border-gray-800 flex justify-between items-center bg-gray-900">
                             <h3 className="font-black text-sm text-white">升级工艺与五金汇总</h3>
                             <span className="text-xs text-gray-300 font-bold">跨板件自动合并</span>
                           </div>
        
                           <div className="overflow-x-auto">
                             <table className="w-full text-left border-collapse text-xs">
                               <thead>
                                 <tr className="bg-gray-50 border-b border-gray-200 text-gray-500 font-bold">
                                   <th className="py-2.5 px-3.5">升级项目</th>
                                   <th className="py-2.5 px-3 text-right whitespace-nowrap">合计数量</th>
                                   <th className="py-2.5 px-3 text-right whitespace-nowrap">单价</th>
                                   <th className="py-2.5 px-3.5 text-right whitespace-nowrap">小计</th>
                                 </tr>
                               </thead>
                               <tbody className="divide-y divide-gray-100">
                                 {mergedPanelUpgrades.map(item => (
                                   <tr key={item.key} className="hover:bg-gray-50">
                                     <td className="py-2.5 px-3.5 font-bold text-gray-900">{item.name}</td>
                                     <td className="py-2.5 px-3 text-right font-mono font-bold text-gray-800 whitespace-nowrap">
                                       {Number.isInteger(item.totalQty) ? item.totalQty : item.totalQty.toFixed(2)} {item.unit}
                                     </td>
                                     <td className="py-2.5 px-3 text-right font-mono font-bold text-gray-700 whitespace-nowrap">
                                       {item.calculation_type === '人工直接输金额' ? '人工计价' : `¥${item.unitPrice.toFixed(2)}/${item.unit}`}
                                     </td>
                                     <td className="py-2.5 px-3.5 text-right font-mono font-black text-gray-900 whitespace-nowrap">
                                       ¥{item.totalAmount.toFixed(2)}
                                     </td>
                                   </tr>
                                 ))}
                               </tbody>
                               <tfoot>
                                 <tr className="bg-gray-50 border-t-2 border-gray-200 font-black text-gray-900">
                                   <td className="py-3 px-3.5 text-left whitespace-nowrap">合计</td>
                                   <td colSpan="2" className="py-3 px-3"></td>
                                   <td className="py-3 px-3.5 text-right font-mono whitespace-nowrap">¥{allPanelsUpgradesTotal.toFixed(2)}</td>
                                 </tr>
                               </tfoot>
                             </table>
                           </div>
                         </div>
                       )}
        
                       {/* ③ 定制板件总计（独立于全订单总价，整体采用深蓝黑色视觉层次） */}
                        <div className="bg-gray-900 text-white rounded-2xl shadow-sm border border-gray-800 p-5 space-y-2.5 text-sm">
                          <div className="flex justify-between items-center">
                            <span className="font-bold text-gray-300">板件基础费用</span>
                            <span className="font-mono font-bold text-white">¥{allPanelsBaseTotal.toFixed(2)}</span>
                          </div>
                          <div className="flex justify-between items-center">
                            <span className="font-bold text-gray-300">升级工艺与五金</span>
                            <span className="font-mono font-bold text-white">¥{allPanelsUpgradesTotal.toFixed(2)}</span>
                          </div>
                          <div className="pt-3 mt-1 border-t border-gray-700 flex justify-between items-center">
                            <span className="font-black text-base text-white">定制板件总计</span>
                            <span className="font-mono text-xl font-black text-white">¥{allPanelsCombinedTotal.toFixed(2)}</span>
                          </div>
                        </div>
                     </>
                   );
                 })()}
                {surchargesSectionJSX}
                </div>
              </div>
            );
          })()}
        </div>

       {/* 底部悬浮算账条 */}
        <div className="fixed bottom-0 right-0 left-80 bg-white border-t p-4 flex justify-between items-center shadow-[0_-10px_20px_rgba(0,0,0,0.02)] z-20">
          <div className="flex gap-6 pl-4 font-bold text-sm">
            <div><div className="text-[10px] text-gray-400">柜体</div>¥{currentCalcs.cabinetPortionTotal.toFixed(0)}</div>
            <div><div className="text-[10px] text-gray-400">门板</div>¥{currentCalcs.doorPortionTotal.toFixed(0)}</div>
            
            {/* ✅ 台面价格显示条件：模块启用且金额大于0 */}
            {activeCabinet && activeCabinet.countertop && activeCabinet && activeCabinet.countertop.enabled && Number(activeCabinet.countertop.subtotal) > 0 && (
              <div>
                <div className="text-[10px] text-gray-400">台面</div>
                ¥{Number(activeCabinet.countertop.subtotal).toFixed(0)}
              </div>
            )}
            
            {/* ✅ 工艺价格显示条件：包含工艺数组且合计金额大于0 */}
            {activeCabinet && activeCabinet.upgrades && activeCabinet && activeCabinet.upgrades.length > 0 && currentCalcs.upgradePortionTotal > 0 && (
              <div>
                <div className="text-[10px] text-gray-400">工艺</div>
                <span className="text-rose-600">¥{currentCalcs.upgradePortionTotal.toFixed(0)}</span>
              </div>
            )}
            {/* ✅ 定制板件价格显示条件：存在板件且金额大于0 */}
            {panelBusinessTotal > 0 && (
              <div>
                <div className="text-[10px] text-gray-400">板件</div>
                <span>¥{panelBusinessTotal.toFixed(0)}</span>
              </div>
            )}
          </div>
          <div className="flex gap-6 items-center pr-4">
            <div className="text-right">
              <div className="text-xs text-gray-500">当前单柜合计</div>
              <div className="text-xl font-black text-gray-800">¥{currentCalcs.baseTotal.toFixed(0)}</div>
            </div>
            <div className="h-10 w-px bg-gray-200"></div>
            <div className="text-right">
              <div className="text-xs text-gray-500">系统全案总计</div>
              <div className={`text-2xl font-black transition-colors ${quoteInfo.discountFinalPrice ? 'text-gray-400 line-through' : 'text-black'}`}>
                ¥{grandTotal.toFixed(0)}
              </div>
            </div>
            <div className="h-10 w-px bg-gray-200"></div>
            <div className="text-right flex flex-col items-end">
              <div className="text-[10px] font-black text-rose-600 tracking-widest uppercase mb-1">Discount / 最终结算价</div>
              <div className="flex items-center gap-1">
                <span className="text-lg font-black text-rose-600">¥</span>
                <input type="number" placeholder="默认系统总价" value={quoteInfo.discountFinalPrice} onChange={e=>setQuoteInfo({...quoteInfo, discountFinalPrice:e.target.value})} className="w-32 border-2 border-rose-200 bg-rose-50 px-3 py-1 rounded-lg font-black text-2xl text-rose-600 outline-none focus:border-rose-400 focus:bg-white text-right shadow-inner transition-colors" />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

// ==========================================
  // 【重构】：独立客户端扫码页 (全字段展示 + 签名锁定)
  // ==========================================
  const renderClientView = () => {
    if (!previewData) return null;
    const { quote, cabinets, upgrades } = previewData;

    return (
      <div className="min-h-screen bg-gray-50 font-sans flex flex-col pb-28 selection:bg-black selection:text-white">
        {/* 顶部 Header */}
        <div className="bg-white py-6 shadow-sm flex flex-col items-center sticky top-0 z-10 border-b border-gray-200">
          <img src="/LOGO英版.png" alt="NOEY" className="h-8 mb-2 object-contain" />
          <div className="text-xs font-black text-gray-900 tracking-widest uppercase">Quotation Review</div>
        </div>

        {/* 基础信息 */}
        <div className="p-4 mt-2">
          <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-200 space-y-3 text-sm">
            <div className="flex justify-between items-center border-b border-gray-100 pb-3 mb-1">
              <span className="text-gray-500 font-bold">订单编号</span>
              <span className="font-mono font-black text-base">{quote.quote_no}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500 font-bold">出单日期</span>
              <span className="font-bold text-gray-800">{new Date(quote.updated_at || quote.created_at).toLocaleDateString('zh-CN')}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500 font-bold">客户名称</span>
              <span className="font-black text-gray-900">{quote.customer_name || '-'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500 font-bold">联系电话</span>
              <span className="font-bold text-gray-900">{quote.customer_phone || '-'}</span>
            </div>
            <div className="flex justify-between items-start">
              <span className="text-gray-500 font-bold whitespace-nowrap">交付地址</span>
              <span className="font-bold text-gray-800 text-right">{quote.delivery_address || '-'}</span>
            </div>
          </div>
        </div>

        {/* 方案明细 - 全量级数据映射 */}
        <div className="px-4 mt-2">
          <h2 className="text-sm font-black text-gray-900 tracking-widest uppercase mb-4 pl-3 border-l-4 border-black">定制方案明细</h2>
          <div className="space-y-6">
            {cabinets.map((cab, idx) => {
              const cabUpgs = upgrades.filter(u => u.cabinet_id === cab.id)
                        .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0)); // 严格对齐最终视觉排序
              const w = parseFloat(cab.width) || 0;
              const h = parseFloat(cab.height) || 0;
              const isArea = h > (rules?.height_threshold || 1000);
              
              const fallbackQty = Number(cab.snap_calc_area || cab.quantity || 0);
              const displayQty = fallbackQty > 0 ? fallbackQty : (isArea ? Math.max((w * h) / 1000000, rules?.minimum_area || 1) : Math.max(w / 1000, (rules?.minimum_width || 1000) / 1000));
              const unitLabel = isArea ? '㎡' : 'm';

              const cabUnitPrice = Number(cab.snap_final_cabinet_price || 0);
              const doorUnitPrice = Number(cab.snap_final_door_price || 0);
              const hasNoDoor = !cab.door_mat_id || doorUnitPrice === 0 || (cab.snap_door_brand || '').includes('无门板');

              const excessDepthFee = Number(cab.excess_depth_fee || 0);
              const upgradesTotal = cabUpgs.reduce((sum, upg) => sum + Number(upg.snap_upgrade_price || 0), 0);
              const unitTotal = Number(cab.cabinet_total_price || 0) + (cab.countertop?.enabled ? Number(cab.countertop.subtotal || 0) : 0);
              const cabinetAndDoorSubtotal = Number(cab.cabinet_total_price || 0) - upgradesTotal;

              const openCabinetSalesPrice = cab.snap_base_cabinet_cost ? Number(cab.snap_base_cabinet_cost) : Math.max(0, Number(cab.cabinet_total_price || 0) - excessDepthFee - upgradesTotal);
              const comprehensiveTotalAmount = hasNoDoor ? openCabinetSalesPrice : ((cabUnitPrice + doorUnitPrice) * displayQty);
              let comprehensiveUnitPrice = displayQty > 0 ? (comprehensiveTotalAmount / displayQty) : 0;

              if (comprehensiveUnitPrice === 0 && Number(cab.cabinet_total_price) > 0 && displayQty > 0) {
                 comprehensiveUnitPrice = Number(cab.cabinet_total_price) / displayQty;
              }
              // 【修复：材质识别兜底逻辑】
                    const material = 
                      cab.material_type || 
                      cab.snap_cabinet_material_name || // 系统实际保存材料名称的快照字段
                      cab.snap_cabinet_material || 
                      cab.cabinet_material || 
                      '';
                      
                    const isStone = material.includes('石');

                    console.log("材质识别", {
                      raw: cab.material_type,
                      snap_name: cab.snap_cabinet_material_name,
                      fallback1: cab.snap_cabinet_material,
                      fallback2: cab.cabinet_material,
                      final: material,
                      isStone
                    });
              const stoneTotal = cabinetAndDoorSubtotal + (Number(cab.countertop?.subtotal) || 0) + upgradesTotal + Number(cab.excess_depth_fee || 0);
              const stoneUnitPrice = displayQty > 0 ? stoneTotal / displayQty : 0;

              if (isStone) {
                console.log("石材柜调试", {
                  cabinetAndDoorSubtotal,
                  countertop: cab.countertop?.subtotal,
                  upgradesTotal,
                  excessDepthFee: Number(cab.excess_depth_fee || 0),
                  stoneTotal
                });
              }
              
              const dispCabType = cab.snap_cabinet_material_name || cab.cabinet_material_remark || '系统柜体';
              const dispDoorType = cab.snap_door_material_name || (cab.snap_door_brand && !cab.snap_door_brand.includes('系统') ? cab.snap_door_brand : '定制门板');

              let specialItemsText = (cab.countertop?.specialItems || []).map(sp => `${sp.name}×${sp.quantity}×¥${sp.unitPrice}`).join('，');
              let combinedRemark = cab.countertop?.remark || '';
              if (specialItemsText) {
                  combinedRemark = combinedRemark ? `${combinedRemark} ｜ 特殊工艺费：${specialItemsText}` : `特殊工艺费：${specialItemsText}`;
              }

              return (
                <div key={cab.id} className="bg-white rounded-xl shadow-sm overflow-hidden border border-gray-200 mb-6">
                  
                  <div className="bg-gray-900 text-white p-3 flex justify-between items-center">
                    <div className="font-black text-sm">{idx + 1}. {cab.name}</div>
                    <div className="text-sm font-bold text-white">¥ {unitTotal.toFixed(2)}</div>
                  </div>

                  {/* 柜体与门板卡片 (无条件渲染) */}
                  <div className="p-3 grid grid-cols-1 md:grid-cols-2 gap-3 leading-snug">
                    <div className="bg-gray-50 p-3 rounded-lg border border-gray-100 text-xs space-y-1.5">
                       <div className="font-bold text-gray-900 border-b border-gray-200 pb-1 mb-1.5">柜体配置</div>
                       <div className="flex justify-between"><span className="text-gray-500 font-normal">材料类型</span><span className="font-bold text-gray-900">{dispCabType}</span></div>
                       <div className="flex justify-between"><span className="text-gray-500 font-normal">指定品牌</span><span className="font-bold text-gray-900">{cab.snap_cabinet_brand || '-'}</span></div>
                       <div className="flex justify-between"><span className="text-gray-500 font-normal">颜色款式</span><span className="font-bold text-gray-900">{cab.snap_cabinet_color || '-'}</span></div>
                       {cab.cabinet_material_remark && <div className="mt-1 pt-1.5 border-t border-gray-100 flex justify-between items-start"><span className="text-gray-500 font-normal">备注</span><span className="font-bold text-rose-600 text-right">{cab.cabinet_material_remark}</span></div>}
                    </div>

                    <div className="bg-gray-50 p-3 rounded-lg border border-gray-100 text-xs space-y-1.5">
                       <div className="font-bold text-gray-900 border-b border-gray-200 pb-1 mb-1.5">门板配置</div>
                       {hasNoDoor ? (
                         <div className="text-gray-500 font-normal">开放式柜体 (无门板)</div>
                       ) : (
                         <>
                           <div className="flex justify-between"><span className="text-gray-500 font-normal">材料类型</span><span className="font-bold text-gray-900">{dispDoorType}</span></div>
                           <div className="flex justify-between"><span className="text-gray-500 font-normal">指定品牌</span><span className="font-bold text-gray-900">{cab.snap_door_brand || '-'}</span></div>
                           <div className="flex justify-between"><span className="text-gray-500 font-normal">颜色款式</span><span className="font-bold text-gray-900">{cab.snap_door_color || '-'}</span></div>
                           <div className="flex justify-between"><span className="text-gray-500 font-normal">表面工艺</span><span className="font-bold text-gray-900">{cab.snap_door_surface_finish || '-'}</span></div>
                           {cab.door_material_remark && <div className="mt-1 pt-1.5 border-t border-gray-100 flex justify-between items-start"><span className="text-gray-500 font-normal">备注</span><span className="font-bold text-rose-600 text-right">{cab.door_material_remark}</span></div>}
                         </>
                       )}
                    </div>
                  </div>

                  {/* 1. 板式柜计算行 (非石材时，保留在柜门配置正下方) */}
                  {!isStone && (
                    <>
                      <div className="px-3 py-1.5 bg-gray-50 border-t border-b border-gray-200 text-xs">
                        <span className="text-gray-500 font-normal">尺寸：</span><span className="font-bold text-gray-900 whitespace-nowrap">W{cab.width}×H{cab.height}×D{cab.depth}</span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 w-full px-3 py-2 bg-gray-50 border-b border-gray-200 text-xs items-center">
                        <div><span className="text-gray-500 font-normal">{isArea ? '面积' : '长度'}：</span><span className="font-bold text-gray-900">{displayQty.toFixed(2)}{unitLabel}</span></div>
                        <div><span className="text-gray-500 font-normal">单价：</span><span className="font-bold text-gray-900">¥{comprehensiveUnitPrice.toFixed(2)}/{unitLabel}</span></div>
                        <div className="text-right"><span className="text-gray-500 font-normal mr-1">小计：</span><span className="font-bold text-gray-900">¥{cabinetAndDoorSubtotal.toFixed(2)}</span></div>
                      </div>
                    </>
                  )}

                  {/* 2. 台面配置 (配置无条件渲染，计算行由 isStone 隐藏) */}
                  {cab.countertop && cab.countertop.enabled && (
                    <div className="p-0 border-b border-gray-200">
                      <div className="p-3">
                        <div className="bg-gray-50 p-3 rounded-lg border border-gray-100 text-xs space-y-1.5">
                           <div className="font-bold text-gray-900 border-b border-gray-200 pb-1 mb-1.5">台面配置</div>
                           <div className="flex justify-between"><span className="text-gray-500 font-normal">材料类型</span><span className="font-bold text-gray-900">{cab.countertop.material || '-'} {cab.countertop.type || ''}</span></div>
                           <div className="flex justify-between"><span className="text-gray-500 font-normal">指定型号</span><span className="font-bold text-gray-900">{cab.countertop.model || '-'}</span></div>
                           <div className="flex justify-between"><span className="text-gray-500 font-normal">指定品牌</span><span className="font-bold text-gray-900">{cab.countertop.brand || '-'}</span></div>
                           {combinedRemark && <div className="mt-1 pt-1.5 border-t border-gray-100 flex justify-between items-start"><span className="text-gray-500 font-normal">备注</span><span className="font-bold text-rose-600 text-right">{combinedRemark}</span></div>}
                        </div>
                      </div>
                      
                      {!isStone && (
                        <div className="grid grid-cols-3 gap-2 w-full px-3 py-2 bg-gray-50 text-xs items-center">
                           <div><span className="text-gray-500 font-normal">长度：</span><span className="font-bold text-gray-900">{cab.countertop.quantity}{cab.countertop.unit}</span></div>
                           <div><span className="text-gray-500 font-normal">单价：</span><span className="font-bold text-gray-900">¥{Number(cab.countertop.unitPrice || cab.countertop.unit_price || 0).toFixed(2)}/{cab.countertop.unit}</span></div>
                           <div className="text-right"><span className="text-gray-500 font-normal mr-1">小计：</span><span className="font-bold text-gray-900">¥{Number(cab.countertop.subtotal || 0).toFixed(2)}</span></div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 3. 石材柜计算行 (物理移动到了台面模块的下方作为最终收口) */}
                  {isStone && (
                    <>
                      <div className="px-3 py-1.5 bg-gray-50 border-b border-gray-200 text-xs">
                        <span className="text-gray-500 font-normal">尺寸：</span><span className="font-bold text-gray-900 whitespace-nowrap">W{cab.width}×H{cab.height}×D{cab.depth}</span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 w-full px-3 py-2 bg-gray-50 border-b border-gray-200 text-xs items-center">
                        <div><span className="text-gray-500 font-normal">{isArea ? '面积' : '长度'}：</span><span className="font-bold text-gray-900">{displayQty.toFixed(2)}{unitLabel}</span></div>
                        <div><span className="text-gray-500 font-normal">单价：</span><span className="font-bold text-gray-900">¥{stoneUnitPrice.toFixed(2)}/{unitLabel}</span></div>
                        <div className="text-right"><span className="text-gray-500 font-normal mr-1">小计：</span><span className="font-bold text-gray-900">¥{stoneTotal.toFixed(2)}</span></div>
                      </div>
                    </>
                  )}

                  {cabUpgs.length > 0 && (
                    <div className="p-0 border-b border-gray-200">
                      <div className="p-3 border-b border-gray-100">
                        <div className="font-bold text-gray-900 pb-1 mb-1 text-xs">升级工艺与五金</div>
                      </div>
                      <div className="space-y-0 text-[10px] md:text-xs">
                         {cabUpgs.map((upg, i) => {
                           const isChild = !!upg.parent_record_id;
                           return (
                             <div key={upg.id} className={`px-3 py-2 border-b border-gray-50 last:border-0 ${isChild ? 'bg-gray-50/50 pl-5 border-l-2 border-gray-200' : ''}`}>
                                <div className="font-bold text-gray-900 break-words">
                                  {isChild ? '↳ ' : ''}{upg.snap_upgrade_name}
                                  {upg.remark && <span className="text-rose-600 font-normal ml-1 text-[10px]">({upg.remark})</span>}
                                </div>
                                <div className="grid grid-cols-3 gap-2 mt-1 items-center">
                                  <div>
                                    <span className="text-gray-500 font-normal">数量：</span>
                                    <span className="font-bold text-gray-900">{upg.quantity}{upg.unit}</span>
                                  </div>
                                  <div>
                                    <span className="text-gray-500 font-normal">单价：</span>
                                    <span className="font-bold text-gray-900">¥{Number(upg.snap_final_unit_price || upg.snap_unit_price || 0).toFixed(2)}/{upg.unit}</span>
                                  </div>
                                  <div className="text-right">
                                    <span className="text-gray-500 font-normal mr-1">小计：</span>
                                    <span className="font-bold text-gray-900">¥{Number(upg.snap_upgrade_price || 0).toFixed(2)}</span>
                                  </div>
                                </div>
                             </div>
                           );
                         })}
                      </div>
                    </div>
                  )}
                  
                  {excessDepthFee > 0 && (
                    <div className="bg-rose-50 px-4 py-2 border-t border-rose-100 flex justify-between text-xs">
                      <span className="text-gray-500 font-normal">超出标准深度附加费</span>
                      <span className="font-bold text-gray-900">+ ¥{excessDepthFee.toFixed(2)}</span>
                    </div>
                  )}

                </div>
              );
            })}
          </div>
        </div>

        {/* 【新增】：独立呈现的订单附加费用 (仅有数据时渲染) */}
          {quote.surcharges && quote.surcharges.length > 0 && (() => {
             // 客户端复刻基础金额的防循环算总价逻辑
             const baseGrandTotal = cabinets.reduce((sum, cab) => {
               const cabUpgs = upgrades.filter(u => u.cabinet_id === cab.id);
               const upgTotal = cabUpgs.reduce((s, upg) => s + Number(upg.snap_upgrade_price || 0), 0);
               return sum + Number(cab.cabinet_total_price || 0) + (cab.countertop?.enabled ? Number(cab.countertop.subtotal || 0) : 0);
             }, 0);
             const surchargesTotal = quote.surcharges.reduce((sum, sc) => {
               let val = 0;
               if (sc.calcType === 'fixed') val = parseFloat(sc.amount) || 0;
               else if (sc.calcType === 'unit') val = (parseFloat(sc.qty) || 0) * (parseFloat(sc.amount) || 0);
               else if (sc.calcType === 'percent') val = baseGrandTotal * ((parseFloat(sc.percentage) || 0) / 100);
               return sum + val;
             }, 0);

             return (
               <div className="mt-6">
                 <h2 className="text-sm font-black text-gray-900 tracking-widest uppercase mb-3 pl-3 border-l-4 border-black">订单附加费用</h2>
                 <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                   {/* 【优化】：容器采用与升级工艺相同的 text-[10px] md:text-xs 和紧凑间距 */}
                   <div className="space-y-0 text-[10px] md:text-xs">
                     {quote.surcharges.map(sc => (
                       <div key={sc.id} className="flex justify-between items-center px-4 py-2.5 border-b border-gray-50 last:border-0">
                         <div className="flex-1 pr-4">
                           {/* 【优化】：名称字号与字重严格对齐升级工艺 */}
                           <div className="font-bold text-gray-900 break-words">{sc.name}</div>
                           <div className="text-[10px] text-gray-500 mt-0.5">
                             {sc.calcType === 'fixed' ? '固定金额计费' : sc.calcType === 'unit' ? `${sc.qty} ${sc.unit} × ¥${sc.amount}/${sc.unit}` : `基于订单基础额 × ${sc.percentage}%`}
                             {sc.remark && <span className="text-rose-600 ml-1"> ｜ 备注: {sc.remark}</span>}
                           </div>
                         </div>
                         {/* 【优化】：金额取消 text-sm，继承父级字号，保持深色与右对齐 */}
                         <div className="font-bold text-gray-900 text-right whitespace-nowrap">
                           ¥ {(() => {
                               if (sc.calcType === 'fixed') return (parseFloat(sc.amount) || 0).toFixed(2);
                               if (sc.calcType === 'unit') return ((parseFloat(sc.qty) || 0) * (parseFloat(sc.amount) || 0)).toFixed(2);
                               if (sc.calcType === 'percent') return (baseGrandTotal * ((parseFloat(sc.percentage) || 0) / 100)).toFixed(2);
                               return '0.00';
                           })()}
                         </div>
                       </div>
                     ))}
                   </div>
                   {/* 【优化】：已完整删除此处的“附加费用合计”行 */}
                 </div>
               </div>
             );
          })()}

        {/* 【新增】：手机端报价条款展示 */}
        <div className="mt-4 bg-white">
          <RenderTermsBlock content={quote.terms_content || DEFAULT_TERMS} />
        </div>

        {/* 签字确认区 (只读锁定 / 书写画板) */}
        <div className="p-6 mt-10 bg-white border-t-[4px] border-black page-break-inside-avoid">
          <h3 className="text-sm font-black text-black tracking-[0.2em] uppercase mb-6 text-center">客户签字 Signature</h3>
          {quote.is_signed && quote.customer_signature ? (
             <div className="w-full flex flex-col items-center border-2 border-gray-100 p-6 rounded-2xl bg-gray-50">
               <img src={quote.customer_signature} alt="Client Signature" className="h-32 object-contain border-b border-gray-300 px-4 pb-4 w-full" />
               <div className="mt-4 text-xs font-bold text-gray-500">✅ 本报价单已由客户确认无误</div>
               <div className="mt-1 text-xs font-mono text-gray-400">确认时间: {new Date(quote.signed_at).toLocaleString('zh-CN')}</div>
             </div>
          ) : (
             <NativeSignaturePad onSave={handleConfirmSignature} />
          )}
        </div>

        {/* 底部悬浮总价 (支持移动端折扣UI) */}
        <div className="fixed bottom-0 left-0 right-0 bg-black text-white px-6 py-4 flex justify-between items-center z-20 shadow-[0_-10px_30px_rgba(0,0,0,0.2)] pb-safe border-t border-gray-900">
          <div className="flex flex-col">
            <span className="text-[10px] font-bold text-gray-300 uppercase tracking-widest">
              {quote.discount_final_price ? 'DISCOUNT / 最终成交价' : 'TOTAL AMOUNT / 全案总计'}
            </span>
            {quote.discount_final_price && (
               <span className="text-[10px] text-gray-500 line-through mt-0.5 font-mono">Orig: ¥{Number(quote.total_amount || 0).toFixed(2)}</span>
            )}
          </div>
          <div className="text-3xl font-black text-white">
             <span className="text-lg mr-1 font-bold">¥</span>
             {Number(quote.discount_final_price || quote.total_amount || 0).toFixed(2)}
          </div>
        </div>
      </div>
    );
  };
// ==========================================
  // 【精修版】：高密度商务级客户报价单 (精准压缩冗余留白，强化信息层级)
  // ==========================================
  const renderQuotePreview = () => {
    if (!previewData) return null;
    const { quote, cabinets, upgrades } = previewData;

    const groupedCabinets = cabinets.reduce((groups, cab) => {
      let spaceName = '未分类空间';
      if (cab.name && cab.name.includes('｜')) spaceName = cab.name.split('｜')[0].trim();
      if (!groups[spaceName]) groups[spaceName] = [];
      groups[spaceName].push(cab);
      return groups;
    }, {});

    return (
      <div className="min-h-screen bg-gray-100 font-sans flex flex-col items-center py-10 pb-20">
        
        {/* 顶部操作条 */}
        <div className="w-full max-w-5xl px-4 md:px-0 mb-6 flex justify-between items-center print:hidden">
          <button onClick={() => setCurrentView('sales-history')} className="text-sm font-bold text-gray-500 hover:text-black transition-colors flex items-center gap-2">
            <span>←</span> 返回列表
          </button>
          <div className="flex gap-4">
            <button onClick={() => window.print()} className="bg-white border border-gray-200 px-4 py-2 rounded text-sm font-bold text-gray-700 hover:bg-gray-50 transition-colors shadow-sm flex items-center gap-2">
              🖨️ 打印格式
            </button>
            <button onClick={handleDownloadPDF} disabled={isLoading} className="bg-black text-white px-5 py-2 rounded text-sm font-bold hover:bg-gray-800 transition-colors shadow-lg flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed">
              📥 {isLoading ? '生成中...' : '下载 PDF'}
            </button>
            <button onClick={() => {
              const url = `${window.location.origin}/#/quote/${previewData.quote.id}`;
              setShareModal({ isOpen: true, url });
            }} className="bg-black text-white px-5 py-2 rounded text-sm font-bold hover:bg-gray-800 shadow-lg flex items-center gap-2">
              ✨ 客户分享
            </button>
          </div>
        </div>

        {/* 专属客户分享二维码弹窗 (高定视觉版) */}
        {shareModal.isOpen && (
          <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-6 backdrop-blur-sm print:hidden">
            <div className="bg-white rounded-3xl p-8 max-w-sm w-full shadow-2xl flex flex-col items-center relative">
              <button onClick={() => setShareModal({ isOpen: false, url: '' })} className="absolute top-4 right-4 text-gray-400 hover:text-black font-black text-xl">✕</button>
              <div className="text-xl font-black text-gray-900 mb-2 tracking-widest">报价确认单</div>
              <img src="/LOGO英版.png" alt="NOEY" className="h-8 mb-6 object-contain" />
              <div className="p-3 border-2 border-gray-100 rounded-2xl mb-5 bg-white shadow-sm">
                <canvas id="share-qr-canvas" className="w-[200px] h-[200px]"></canvas>
              </div>
              <div className="text-center w-full mb-6 bg-gray-50 p-4 rounded-xl">
                <div className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Order No.</div>
                <div className="font-mono font-black text-gray-900 text-base">{previewData?.quote?.quote_no}</div>
                <div className="text-xs font-bold text-gray-500 mt-2">日期：{new Date().toLocaleDateString('zh-CN')}</div>
              </div>
              <button onClick={() => { navigator.clipboard.writeText(shareModal.url); showToast('链接已复制'); }} className="w-full bg-black text-white py-4 rounded-xl font-bold hover:bg-gray-800 shadow-md">🔗 复制分享链接</button>
            </div>
          </div>
        )}

        {/* 核心文档容器 */}
        <div id="quote-document-container" className="bg-white w-full max-w-5xl shadow-2xl print:shadow-none print:w-full pb-10 print:pb-0">
          
        {/* Header 阵列: 顶边距极小，左右高度严格对齐，信息高密度紧凑 */}
          <div className="px-8 md:px-12 pt-4 pb-2 print:px-8 print:pt-3 print:pb-1.5 flex justify-between items-stretch border-b-[3px] border-black">
            
            {/* 左侧 Logo 区域: 进一步等比放大，消除上下留白，与右侧绝对等高 */}
            <div className="flex-shrink-0 flex items-center">
              <img src="/LOGO英版.png" alt="NOEY" className="h-[95px] print:h-[82px] object-contain object-left" />
            </div>
            
            {/* 右侧 标题与信息区域: 标题右对齐，表格内部横向加宽，整体靠右 */}
            <div className="flex flex-col justify-between items-end">
              <h1 className="text-[18px] print:text-[16px] font-black text-black tracking-[0.2em] uppercase leading-none mb-2 print:mb-1.5">
                QUOTATION
              </h1>
              <table className="text-[11.5px] print:text-[10px] text-gray-800 border-collapse leading-tight">
                <tbody>
                  <tr>
                    <td className="text-gray-500 font-medium pr-6 print:pr-5 pb-[2px] print:pb-[1.5px] whitespace-nowrap text-left"><span className="tracking-[0.2em]">单号</span> CODE</td>
                    <td className="text-gray-500 px-3 print:px-2 pb-[2px] print:pb-[1.5px] text-center">:</td>
                    <td className="font-bold pb-[2px] print:pb-[1.5px] text-left text-black">{quote.quote_no}</td>
                  </tr>
                  <tr>
                    <td className="text-gray-500 font-medium pr-6 print:pr-5 pb-[2px] print:pb-[1.5px] whitespace-nowrap text-left"><span className="tracking-[0.2em]">日期</span> DATE</td>
                    <td className="text-gray-500 px-3 print:px-2 pb-[2px] print:pb-[1.5px] text-center">:</td>
                    <td className="font-bold pb-[2px] print:pb-[1.5px] text-left text-black">{new Date(quote.updated_at || quote.created_at).toLocaleDateString('zh-CN')}</td>
                  </tr>
                  <tr>
                    <td className="text-gray-500 font-medium pr-6 print:pr-5 pb-[2px] print:pb-[1.5px] whitespace-nowrap text-left"><span className="tracking-[0.2em]">客户</span> CUST</td>
                    <td className="text-gray-500 px-3 print:px-2 pb-[2px] print:pb-[1.5px] text-center">:</td>
                    <td className="font-bold pb-[2px] print:pb-[1.5px] text-left text-black">{quote.customer_name || '-'}</td>
                  </tr>
                  <tr>
                    <td className="text-gray-500 font-medium pr-6 print:pr-5 pb-[2px] print:pb-[1.5px] whitespace-nowrap text-left"><span className="tracking-[0.2em]">电话</span> TEL</td>
                    <td className="text-gray-500 px-3 print:px-2 pb-[2px] print:pb-[1.5px] text-center">:</td>
                    <td className="font-bold pb-[2px] print:pb-[1.5px] text-left text-black">{quote.customer_phone || '-'}</td>
                  </tr>
                  <tr>
                    <td className="text-gray-500 font-medium pr-6 print:pr-5 pb-0 whitespace-nowrap text-left"><span className="tracking-[0.2em]">地址</span> ADD</td>
                    <td className="text-gray-500 px-3 print:px-2 pb-0 text-center">:</td>
                    <td className="font-bold pb-0 text-left text-black">{quote.delivery_address || '-'}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* 柜体清单主循环区域 (高密度信息折叠) */}
          {cabinets.length > 0 && (
          <div className="px-8 md:px-12 py-8 print:px-8 print:py-6">
            {Object.entries(groupedCabinets).map(([space, spaceCabinets]) => (
              <div key={space} className="mb-8 print:mb-6 page-break-inside-avoid">
                {/* 空间大标题保留分割线 */}
                <div className="flex justify-between items-end border-b-2 border-gray-900 pb-2 mb-4 print:mb-3">
                  <h3 className="text-lg print:text-base font-black text-black tracking-[0.1em] uppercase">{space}</h3>
                  <span className="text-[10px] print:text-[9px] text-gray-500 font-bold uppercase tracking-widest">/ {spaceCabinets.length} UNIT(S)</span>
                </div>
                
                <div className="space-y-6 print:space-y-4">
                  {spaceCabinets.map(cab => {
                    const cabUpgrades = upgrades.filter(u => u.cabinet_id === cab.id)
                        .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
                    const w = parseFloat(cab.width) || 0;
                    const h = parseFloat(cab.height) || 0;
                    const isArea = h > (rules?.height_threshold || 1000);
                    
                    const fallbackQty = Number(cab.snap_calc_area || cab.quantity || 0);
                    const displayQty = fallbackQty > 0 ? fallbackQty : (isArea ? Math.max((w * h) / 1000000, rules?.minimum_area || 1) : Math.max(w / 1000, (rules?.minimum_width || 1000) / 1000));
                    const unitLabel = isArea ? '㎡' : 'm';

                    const cabUnitPrice = Number(cab.snap_final_cabinet_price || 0);
                    const doorUnitPrice = Number(cab.snap_final_door_price || 0);
                    const hasNoDoor = !cab.door_mat_id || doorUnitPrice === 0 || (cab.snap_door_brand || '').includes('无门板');

                    // 【核心修复】：清理冗余和重复声明的常量
                    const excessDepthFee = Number(cab.excess_depth_fee || 0);
                    const upgradesTotal = cabUpgrades.reduce((sum, upg) => sum + Number(upg.snap_upgrade_price || 0), 0);
                    const unitTotal = Number(cab.cabinet_total_price || 0) + (cab.countertop?.enabled ? Number(cab.countertop.subtotal || 0) : 0);
                    const cabinetAndDoorSubtotal = Number(cab.cabinet_total_price || 0) - upgradesTotal;

                    const openCabinetSalesPrice = cab.snap_base_cabinet_cost ? Number(cab.snap_base_cabinet_cost) : Math.max(0, Number(cab.cabinet_total_price || 0) - excessDepthFee - upgradesTotal);
                    const comprehensiveTotalAmount = hasNoDoor ? openCabinetSalesPrice : ((cabUnitPrice + doorUnitPrice) * displayQty);
                    
                    let comprehensiveUnitPrice = displayQty > 0 ? (comprehensiveTotalAmount / displayQty) : 0;
                    if (comprehensiveUnitPrice === 0 && Number(cab.cabinet_total_price) > 0 && displayQty > 0) {
                       comprehensiveUnitPrice = Number(cab.cabinet_total_price) / displayQty;
                    }
                                                        
                    // 【修复：材质识别兜底逻辑】
                    const material = 
                      cab.material_type || 
                      cab.snap_cabinet_material_name || // 系统实际保存材料名称的快照字段
                      cab.snap_cabinet_material || 
                      cab.cabinet_material || 
                      '';
                      
                    const isStone = material.includes('石');

                    console.log("材质识别", {
                      raw: cab.material_type,
                      snap_name: cab.snap_cabinet_material_name,
                      fallback1: cab.snap_cabinet_material,
                      fallback2: cab.cabinet_material,
                      final: material,
                      isStone
                    });
                    const stoneTotal = cabinetAndDoorSubtotal + (Number(cab.countertop?.subtotal) || 0) + upgradesTotal + Number(cab.excess_depth_fee || 0);
                    const stoneUnitPrice = displayQty > 0 ? stoneTotal / displayQty : 0;
      
                    if (isStone) {
                      console.log("石材柜调试", {
                        cabinetAndDoorSubtotal,
                        countertop: cab.countertop?.subtotal,
                        upgradesTotal,
                        excessDepthFee: Number(cab.excess_depth_fee || 0),
                        stoneTotal
                      });
                    }
                    
                    const dispCabType = cab.snap_cabinet_material_name || cab.cabinet_material_remark || '系统柜体';
                    const dispDoorType = cab.snap_door_material_name || (cab.snap_door_brand && !cab.snap_door_brand.includes('系统') ? cab.snap_door_brand : '定制门板');

                    // 【台面特殊工艺处理为备注】
                    let specialItemsText = (cab.countertop?.specialItems || []).map(sp => `${sp.name}×${sp.quantity}×¥${sp.unitPrice}`).join('，');
                    let combinedRemark = cab.countertop?.remark || '';
                    if (specialItemsText) {
                        combinedRemark = combinedRemark ? `${combinedRemark} ｜ 特殊工艺费：${specialItemsText}` : `特殊工艺费：${specialItemsText}`;
                    }

                    return (
                      <div key={cab.id} className="page-break-inside-avoid border border-gray-300 print:border-gray-400 bg-white shadow-sm mb-6 print:mb-4">
                        
                        <div className="bg-gray-100 px-4 py-2 print:px-3 print:py-1.5 flex justify-between items-center border-b border-gray-300">
                          <h4 className="font-black text-gray-900 text-sm print:text-xs tracking-wide">{cab.name.split('｜')[1] || cab.name}</h4>
                          <span className="text-base print:text-sm font-black text-gray-900">¥ {unitTotal.toFixed(2)}</span>
                        </div>

                        {/* 柜体与门板配置区 (无条件渲染) */}
                        <div className="p-3 print:p-2 flex flex-col md:flex-row print:flex-row gap-6 print:gap-4 leading-snug border-b border-gray-100">
                          <div className="flex-1 space-y-1.5 text-[12px] print:text-[10px]">
                            <div className="font-bold text-gray-900 border-b border-gray-200 pb-1 mb-1.5 uppercase tracking-widest text-[10px] print:text-[9px]">柜体配置 CABINET</div>
                            <div className="flex justify-between"><span className="text-gray-500 font-normal">材料类型</span><span className="font-bold text-gray-900">{dispCabType}</span></div>
                            <div className="flex justify-between"><span className="text-gray-500 font-normal">指定品牌</span><span className="font-bold text-gray-900">{cab.snap_cabinet_brand || '-'}</span></div>
                            <div className="flex justify-between"><span className="text-gray-500 font-normal">颜色款式</span><span className="font-bold text-gray-900">{cab.snap_cabinet_color || '-'}</span></div>
                            <div className="flex justify-between"><span className="text-gray-500 font-normal">规格参数</span><span className="font-bold text-gray-900">{cab.cabinet_thickness || 18}mm / {cab.snap_back_panel_spec || '-'}</span></div>
                            {cab.cabinet_material_remark && <div className="flex justify-between items-start pt-1 mt-1 border-t border-gray-100"><span className="text-gray-500 font-normal">备注</span><span className="font-bold text-rose-600 text-right">{cab.cabinet_material_remark}</span></div>}
                          </div>

                          <div className="flex-1 space-y-1.5 text-[12px] print:text-[10px]">
                            <div className="font-bold text-gray-900 border-b border-gray-200 pb-1 mb-1.5 uppercase tracking-widest text-[10px] print:text-[9px]">门板配置 DOOR</div>
                            {hasNoDoor ? (
                              <div className="text-gray-500 font-normal">开放式柜体 (无门板)</div>
                            ) : (
                              <>
                                <div className="flex justify-between"><span className="text-gray-500 font-normal">材料类型</span><span className="font-bold text-gray-900">{dispDoorType}</span></div>
                                <div className="flex justify-between"><span className="text-gray-500 font-normal">指定品牌</span><span className="font-bold text-gray-900">{cab.snap_door_brand || '-'}</span></div>
                                <div className="flex justify-between"><span className="text-gray-500 font-normal">颜色款式</span><span className="font-bold text-gray-900">{cab.snap_door_color || '-'}</span></div>
                                <div className="flex justify-between"><span className="text-gray-500 font-normal">表面工艺</span><span className="font-bold text-gray-900">{cab.snap_door_surface_finish || '-'}</span></div>
                                {cab.door_material_remark && <div className="flex justify-between items-start pt-1 mt-1 border-t border-gray-100"><span className="text-gray-500 font-normal">备注</span><span className="font-bold text-rose-600 text-right">{cab.door_material_remark}</span></div>}
                              </>
                            )}
                          </div>
                        </div>

                        {/* 1. 板式柜计算行 (非石材时，保留在柜门配置正下方) */}
                        {!isStone && (
                          <>
                            <div className="px-4 py-1.5 print:px-3 print:py-1 bg-gray-50 border-b border-gray-200 text-[12px] print:text-[10px]">
                              <span className="text-gray-500 font-normal">尺寸：</span><span className="font-bold text-gray-900 whitespace-nowrap">W{cab.width}×H{cab.height}×D{cab.depth}</span>
                            </div>
                            <div className="grid grid-cols-3 gap-4 w-full px-4 py-2 print:px-3 print:py-1.5 bg-gray-50 border-b border-gray-200 text-[12px] print:text-[10px] items-center">
                              <div><span className="text-gray-500 font-normal">{isArea ? '面积' : '长度'}：</span><span className="font-bold text-gray-900">{displayQty.toFixed(2)}{unitLabel}</span></div>
                              <div><span className="text-gray-500 font-normal">单价：</span><span className="font-bold text-gray-900">¥{comprehensiveUnitPrice.toFixed(2)}/{unitLabel}</span></div>
                              <div className="text-right"><span className="text-gray-500 font-normal mr-2">小计：</span><span className="font-bold text-gray-900">¥{cabinetAndDoorSubtotal.toFixed(2)}</span></div>
                            </div>
                          </>
                        )}

                        {/* 2. 台面配置区 (配置无条件渲染，计算行由 isStone 隐藏) */}
                        {cab.countertop && cab.countertop.enabled && (
                          <div className="p-0 border-b border-gray-200">
                            <div className="p-3 print:p-2 border-b border-gray-100">
                              <div className="font-bold text-gray-900 border-b border-gray-200 pb-1 mb-1.5 uppercase tracking-widest text-[10px] print:text-[9px]">台面配置 COUNTERTOP</div>
                              <div className="flex flex-col md:flex-row print:flex-row gap-6 print:gap-4 leading-snug">
                                <div className="flex-1 space-y-1.5 text-[12px] print:text-[10px]">
                                  <div className="flex justify-between"><span className="text-gray-500 font-normal">材料类型</span><span className="font-bold text-gray-900">{cab.countertop.material || '-'} {cab.countertop.type || ''}</span></div>
                                  <div className="flex justify-between"><span className="text-gray-500 font-normal">指定型号</span><span className="font-bold text-gray-900">{cab.countertop.model || '-'}</span></div>
                                </div>
                                <div className="flex-1 space-y-1.5 text-[12px] print:text-[10px]">
                                  <div className="flex justify-between"><span className="text-gray-500 font-normal">指定品牌</span><span className="font-bold text-gray-900">{cab.countertop.brand || '-'}</span></div>
                                  {combinedRemark && <div className="flex justify-between items-start"><span className="text-gray-500 font-normal">备注</span><span className="font-bold text-rose-600 text-right">{combinedRemark}</span></div>}
                                </div>
                              </div>
                            </div>
                            
                            {!isStone && (
                              <div className="grid grid-cols-3 gap-4 w-full px-4 py-2 print:px-3 print:py-1.5 bg-gray-50 text-[12px] print:text-[10px] items-center">
                                <div><span className="text-gray-500 font-normal">长度：</span><span className="font-bold text-gray-900">{cab.countertop.quantity}{cab.countertop.unit}</span></div>
                                <div><span className="text-gray-500 font-normal">单价：</span><span className="font-bold text-gray-900">¥{Number(cab.countertop.unitPrice || cab.countertop.unit_price || 0).toFixed(2)}/{cab.countertop.unit}</span></div>
                                <div className="text-right"><span className="text-gray-500 font-normal mr-2">小计：</span><span className="font-bold text-gray-900">¥{Number(cab.countertop.subtotal || 0).toFixed(2)}</span></div>
                              </div>
                            )}
                          </div>
                        )}

                        {/* 3. 石材柜计算行 (物理移动到了台面模块的下方作为最终收口) */}
                        {isStone && (
                          <>
                            <div className="px-4 py-1.5 print:px-3 print:py-1 bg-gray-50 border-b border-gray-200 text-[12px] print:text-[10px]">
                              <span className="text-gray-500 font-normal">尺寸：</span><span className="font-bold text-gray-900 whitespace-nowrap">W{cab.width}×H{cab.height}×D{cab.depth}</span>
                            </div>
                            <div className="grid grid-cols-3 gap-4 w-full px-4 py-2 print:px-3 print:py-1.5 bg-gray-50 border-b border-gray-200 text-[12px] print:text-[10px] items-center">
                              <div><span className="text-gray-500 font-normal">{isArea ? '面积' : '长度'}：</span><span className="font-bold text-gray-900">{displayQty.toFixed(2)}{unitLabel}</span></div>
                              <div><span className="text-gray-500 font-normal">单价：</span><span className="font-bold text-gray-900">¥{stoneUnitPrice.toFixed(2)}/{unitLabel}</span></div>
                              <div className="text-right"><span className="text-gray-500 font-normal mr-2">小计：</span><span className="font-bold text-gray-900">¥{stoneTotal.toFixed(2)}</span></div>
                            </div>
                          </>
                        )}

                        {/* 工艺配置区 */}
                        {cabUpgrades.length > 0 && (
                          <div className="p-0 border-b border-gray-200">
                            <div className="p-3 print:p-2 border-b border-gray-100">
                              <div className="font-bold text-gray-900 pb-1 mb-1 uppercase tracking-widest text-[10px] print:text-[9px]">升级工艺与五金 UPGRADES</div>
                            </div>
                            <div className="space-y-0 text-[12px] print:text-[10px]">
                              {cabUpgrades.map(upg => {
                                const isChild = !!upg.parent_record_id;
                                return (
                                  <div key={upg.id} className={`px-4 py-2 border-b border-gray-50 last:border-0 ${isChild ? 'bg-gray-50/50 pl-8 border-l-2 border-gray-200' : ''}`}>
                                    <div className="font-bold text-gray-900">
                                      {isChild ? '↳ ' : ''}{upg.snap_upgrade_name}
                                      {upg.remark && <span className="text-rose-600 font-normal ml-1">({upg.remark})</span>}
                                    </div>
                                    <div className="grid grid-cols-3 gap-4 mt-1 items-center">
                                      <div>
                                        <span className="text-gray-500 font-normal">数量：</span>
                                        <span className="font-bold text-gray-900">
                                          {upg.quantity}{upg.unit}
                                        </span>
                                      </div>
                                      <div>
                                        <span className="text-gray-500 font-normal">单价：</span>
                                        <span className="font-bold text-gray-900">
                                          ¥{Number(upg.snap_final_unit_price || upg.snap_unit_price || 0).toFixed(2)}/{upg.unit}
                                        </span>
                                      </div>
                                      <div className="text-right">
                                        <span className="text-gray-500 font-normal mr-1">小计：</span>
                                        <span className="font-bold text-gray-900">
                                          ¥{Number(upg.snap_upgrade_price || 0).toFixed(2)}
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {excessDepthFee > 0 && (
                          <div className="px-4 py-2 print:px-3 print:py-1 bg-gray-50 text-[12px] print:text-[10px] flex justify-between">
                            <span className="text-gray-500 font-normal">超出标准深度附加费 (实深 {cab.depth}mm)</span>
                            <span className="font-bold text-gray-900">+ ¥{excessDepthFee.toFixed(2)}</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          )}

          {/* 【第二阶段统一版】：PDF / 内部预览版 定制板件明细与升级工艺（双表独立合计行） */}
          {(() => {
            const panelSummary = getPanelsDisplaySummary(quote.custom_panels, rules?.panel_min_area || 0.1);
            if (!panelSummary.hasPanels) return null;

            return (
              <div className={`px-8 md:px-12 py-6 print:px-8 print:py-4 ${cabinets.length > 0 ? 'border-t border-gray-200' : ''}`}>
                {/* 1. 定制板件标题行：右侧仅保留板件数量，不显示总价 */}
                <div className="flex justify-between items-end border-b-2 border-gray-900 pb-2 mb-4 print:mb-3 page-break-inside-avoid">
                  <h3 className="text-lg print:text-base font-black text-black tracking-[0.1em] uppercase">定制板件 CUSTOM PANELS</h3>
                  <span className="text-[10px] print:text-[9px] text-gray-500 font-bold uppercase tracking-widest">/ {panelSummary.rows.length} ITEM(S)</span>
                </div>

                {/* 2. 定制板件明细表格 + 独立板件合计行（面积 + 数量 + 金额） */}
                <div className={`border border-gray-300 print:border-gray-400 bg-white overflow-hidden ${panelSummary.mergedUpgrades.length > 0 ? 'mb-5 print:mb-3' : ''}`}>
                  <table className="w-full text-left border-collapse text-[12px] print:text-[10px]">
                    <thead>
                      <tr className="bg-gray-100 border-b border-gray-300 text-gray-700 font-bold">
                        <th className="py-2 px-2.5 w-10 text-left whitespace-nowrap">序号</th>
                        <th className="py-2 px-2.5 whitespace-nowrap">项目 / 尺寸(mm)</th>
                        <th className="py-2 px-2 w-16 text-center whitespace-nowrap">开门方向</th>
                        <th className="py-2 px-2.5 whitespace-nowrap">材料与配置</th>
                        <th className="py-2 px-2.5 w-20 text-right whitespace-nowrap">计价面积</th>
                        <th className="py-2 px-2.5 w-20 text-right whitespace-nowrap">单价</th>
                        <th className="py-2 px-2 w-12 text-right whitespace-nowrap">数量</th>
                        <th className="py-2 px-2.5 w-24 text-right whitespace-nowrap">小计</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {panelSummary.rows.map(({ panel, seq, calc }) => {
                        const metaParts = [
                          panel.snap_door_surface_finish,
                          panel.snap_door_brand,
                          panel.snap_door_color
                        ].filter(Boolean);
                        return (
                          <tr key={panel.id || seq} className="page-break-inside-avoid">
                            <td className="py-2 px-2.5 font-mono font-bold text-gray-700 align-top">{seq}</td>
                            <td className="py-2 px-2.5 align-top">
                              <div className="font-bold text-gray-900">{panel.name || '定制板件'}</div>
                              <div className="text-[11px] print:text-[9px] font-mono text-gray-500 whitespace-nowrap">
                                W{panel.width || 0}×H{panel.height || 0}
                              </div>
                              {panel.remark && (
                                <div className="text-[11px] print:text-[9px] text-rose-600 font-bold mt-0.5">备注: {panel.remark}</div>
                              )}
                            </td>
                            <td className="py-2 px-2 text-center font-bold text-gray-800 align-top whitespace-nowrap">
                              {panel.open_direction || '-'}
                            </td>
                            <td className="py-2 px-2.5 align-top">
                              <div className="font-bold text-gray-900">{panel.snap_door_name || '-'}</div>
                              {metaParts.length > 0 && (
                                <div className="text-[11px] print:text-[9px] text-gray-500 mt-0.5">{metaParts.join(' / ')}</div>
                              )}
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono font-bold text-gray-900 align-top whitespace-nowrap">
                              {calc.totalBillableArea.toFixed(3)}㎡
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono font-bold text-gray-900 align-top whitespace-nowrap">
                              ¥{calc.finalUnitPrice.toFixed(2)}/㎡
                            </td>
                            <td className="py-2 px-2 text-right font-mono font-bold text-gray-900 align-top whitespace-nowrap">
                              {calc.qty}
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono font-bold text-gray-900 align-top whitespace-nowrap">
                              ¥{calc.panelBaseCost.toFixed(2)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="bg-gray-50 border-t-2 border-gray-300 font-black text-gray-900 page-break-inside-avoid">
                        <td className="py-2.5 px-2.5 text-left whitespace-nowrap">合计</td>
                        <td colSpan="3" className="py-2.5 px-2.5"></td>
                        <td className="py-2.5 px-2.5 text-right font-mono whitespace-nowrap">{panelSummary.totalArea.toFixed(3)}㎡</td>
                        <td className="py-2.5 px-2.5"></td>
                        <td className="py-2.5 px-2 text-right font-mono whitespace-nowrap">{panelSummary.totalQty}</td>
                        <td className="py-2.5 px-2.5 text-right font-mono whitespace-nowrap">¥{panelSummary.baseTotal.toFixed(2)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* 3. 定制板件升级工艺与五金 + 独立工艺合计行（总数量 + 总金额，无工艺自动隐藏） */}
                {panelSummary.mergedUpgrades.length > 0 && (
                  <div className="border border-gray-300 print:border-gray-400 bg-white overflow-hidden">
                    <div className="bg-gray-100 px-3 py-2 print:py-1.5 border-b border-gray-300 font-bold text-gray-900 uppercase tracking-widest text-[10px] print:text-[9px] page-break-inside-avoid">
                      定制板件升级工艺与五金 PANEL UPGRADES
                    </div>
                    <table className="w-full text-left border-collapse text-[12px] print:text-[10px]">
                      <thead>
                        <tr className="bg-gray-50 border-b border-gray-200 text-gray-600 font-bold">
                          <th className="py-2 px-3">升级项目</th>
                          <th className="py-2 px-3 w-28 text-right whitespace-nowrap">合计数量</th>
                          <th className="py-2 px-3 w-28 text-right whitespace-nowrap">单价</th>
                          <th className="py-2 px-3 w-28 text-right whitespace-nowrap">小计</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {panelSummary.mergedUpgrades.map(item => (
                          <tr key={item.key} className="page-break-inside-avoid">
                            <td className="py-2 px-3 font-bold text-gray-900">{item.name}</td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-gray-900 whitespace-nowrap">
                              {Number.isInteger(item.totalQty) ? item.totalQty : item.totalQty.toFixed(2)} {item.unit}
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-gray-800 whitespace-nowrap">
                              {item.calculation_type === '人工直接输金额' ? '人工计价' : `¥${item.unitPrice.toFixed(2)}/${item.unit}`}
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-gray-900 whitespace-nowrap">
                              ¥{item.totalAmount.toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="bg-gray-50 border-t-2 border-gray-300 font-black text-gray-900 page-break-inside-avoid">
                          <td className="py-2.5 px-3 text-left whitespace-nowrap">合计</td>
                          <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">{panelSummary.upgradeQtyDisplay}</td>
                          <td className="py-2.5 px-3"></td>
                          <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">¥{panelSummary.upgradesTotal.toFixed(2)}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </div>
            );
          })()}
          {/* 【新增】：PDF 版订单附加费用 */}
          {quote.surcharges && quote.surcharges.length > 0 && (() => {
             const cabinetBaseTotal = cabinets.reduce((sum, cab) => sum + Number(cab.cabinet_total_price || 0) + (cab.countertop?.enabled ? Number(cab.countertop.subtotal || 0) : 0), 0);
             const panelBusinessTotal = getPanelsDisplaySummary(quote.custom_panels, rules?.panel_min_area || 0.1).combinedTotal;
             const baseGrandTotal = cabinetBaseTotal + panelBusinessTotal;
             const surchargesTotal = quote.surcharges.reduce((sum, sc) => {
               if (sc.calcType === 'fixed') return sum + (parseFloat(sc.amount) || 0);
               if (sc.calcType === 'unit') return sum + ((parseFloat(sc.qty) || 0) * (parseFloat(sc.amount) || 0));
               if (sc.calcType === 'percent') return sum + (baseGrandTotal * ((parseFloat(sc.percentage) || 0) / 100));
               return sum;
             }, 0);

             return (
               <div className="px-8 md:px-12 py-6 print:px-8 print:py-4 page-break-inside-avoid border-t border-gray-200">
                 <div className="flex justify-between items-end border-b-2 border-gray-900 pb-2 mb-4 print:mb-3">
                   <h3 className="text-lg print:text-base font-black text-black tracking-[0.1em] uppercase">订单附加费用 SURCHARGES</h3>
                 </div>
                 
                 <div className="border border-gray-300 print:border-gray-400 bg-white shadow-sm">
                   {quote.surcharges.map((sc, idx) => (
                     <div key={sc.id} className={`flex justify-between items-center px-4 py-3 print:px-3 print:py-2 ${idx !== quote.surcharges.length - 1 ? 'border-b border-gray-100' : ''}`}>
                       <div className="flex-1">
                         <div className="font-bold text-gray-900 text-[13px] print:text-[11px] mb-1">{sc.name}</div>
                         <div className="text-[11px] print:text-[9px] text-gray-500">
                           {sc.calcType === 'fixed' ? '固定金额' : sc.calcType === 'unit' ? `${sc.qty} ${sc.unit} × ¥${sc.amount}/${sc.unit}` : `税率/费率: ${sc.percentage}% (基数: ¥${baseGrandTotal.toFixed(2)})`}
                           {sc.remark && <span className="text-rose-600 ml-1"> ｜ 备注: {sc.remark}</span>}
                         </div>
                       </div>
                       <div className="text-right font-bold text-gray-900 text-[12px] print:text-[10px]">
                          ¥ {(() => {
                            if (sc.calcType === 'fixed') return (parseFloat(sc.amount) || 0).toFixed(2);
                            if (sc.calcType === 'unit') return ((parseFloat(sc.qty) || 0) * (parseFloat(sc.amount) || 0)).toFixed(2);
                            if (sc.calcType === 'percent') return (baseGrandTotal * ((parseFloat(sc.percentage) || 0) / 100)).toFixed(2);
                            return '0.00';
                          })()}
                       </div>
                     </div>
                   ))}
                   {/* 【优化】：已完整删除此处的“附加费用小计 Subtotal”行 */}
                 </div>
               </div>
             );
          })()}
  
          {/* 全案总计 Footer (保留大留白与划线降级，彰显重要性) */}
          <div className="bg-black text-white px-8 md:px-12 py-8 print:px-8 print:py-6 flex flex-col md:flex-row print:flex-row justify-between items-center print:border-t-[4px] print:border-black print:bg-white print:text-black page-break-inside-avoid">
            <div className="mb-4 md:mb-0 print:mb-0 text-center md:text-left print:text-left">
              <span className="font-bold text-sm print:text-[11px] tracking-widest uppercase block text-gray-300 print:text-gray-500">
                {quote.discount_final_price ? 'Discount / 最终结算价' : 'Total Amount / 全案总计'}
              </span>
            </div>
            <div className="flex flex-col items-center md:items-end print:items-end text-right">
               {quote.discount_final_price ? (
                 <>
                   <div className="text-gray-400 print:text-gray-400 font-bold text-lg print:text-[11px] line-through decoration-gray-500 decoration-2 mb-1">
                     Original: ¥{Number(quote.total_amount || 0).toFixed(2)}
                   </div>
                   <div className="text-5xl print:text-3xl font-black tracking-tighter text-white print:text-black flex items-baseline gap-3">
                     <span className="text-lg print:text-[10px] font-bold text-gray-300 print:text-gray-500 tracking-widest uppercase">Final</span>
                     ¥{Number(quote.discount_final_price).toFixed(2)}
                   </div>
                 </>
               ) : (
                 <span className="text-5xl print:text-3xl font-black tracking-tighter">¥{Number(quote.total_amount || 0).toFixed(2)}</span>
               )}
            </div>
          </div>

          {/* 统一报价条款模块 */}
          <RenderTermsBlock content={quote.terms_content || DEFAULT_TERMS} />

          {/* PDF 签名锁定区 */}
          {quote.is_signed && quote.customer_signature && (
            <div className="px-8 md:px-12 print:px-8 py-8 print:py-6 bg-white w-full border-t border-gray-200 page-break-inside-avoid">
              <h3 className="text-sm print:text-xs font-black text-black tracking-widest uppercase mb-4 print:mb-2">客户签字 SIGNATURE</h3>
              <div className="flex flex-col items-start">
                <img src={quote.customer_signature} alt="Client Signature" className="h-24 md:h-28 print:h-20 object-contain border-b border-gray-300 pb-2 mb-3" />
                <div className="text-[11px] print:text-[9px] font-bold text-gray-500">
                  ✅ 客户已于 {new Date(quote.signed_at).toLocaleString('zh-CN')} 确认此报价方案
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 底部版权信息 (仅屏显) */}
        <div className="mt-8 text-center text-[10px] text-gray-400 uppercase tracking-widest font-bold print:hidden">
          <div className="mb-1 text-gray-500">NOEY Custom Furniture System</div>
          <div>Designed for NOEY Furniture © 2026. All Rights Reserved.</div>
        </div>
      </div>
    );
  };
// ==========================================
  // 【Phase 2 新增】：渲染历史报价列表界面 (卡片式布局)
  // 插入位置：在 renderAdmin() 之前
  // ==========================================
  const renderSalesHistory = () => {
    // 搜索过滤逻辑
    const filteredHistory = historyList.filter(q => {
      if (!searchQuery) return true;
      const lowerQuery = searchQuery.toLowerCase();
      return (
        (q.customer_name && q.customer_name.toLowerCase().includes(lowerQuery)) ||
        (q.customer_phone && q.customer_phone.includes(lowerQuery)) ||
        (q.quote_no && q.quote_no.toLowerCase().includes(lowerQuery))
      );
    });

    return (
      <div className="min-h-screen bg-gray-50 font-sans flex flex-col pb-20">
        {/* 顶部导航 */}
        <div className="bg-white h-16 border-b border-gray-200 flex items-center justify-between px-6 shadow-sm shrink-0">
          <button onClick={() => setCurrentView('home')} className="text-sm font-bold text-gray-500 hover:text-black transition-colors">← 返回首页</button>
          <div className="font-black text-xl">NOEY<span className="font-light">QUOTATION</span><span className="text-xs ml-2 bg-gray-100 px-2 py-1 rounded text-gray-500">Quote Archive</span></div>
          <div className="w-16"></div>
        </div>

        {/* 搜索与控制区 */}
        <div className="max-w-6xl w-full mx-auto mt-8 px-6">
          <div className="bg-white p-4 rounded-3xl shadow-sm border border-gray-100 mb-8 flex flex-col md:flex-row gap-4 items-center">
            <div className="flex-1 w-full flex items-center gap-3 bg-gray-50 px-5 py-3 rounded-2xl border border-transparent focus-within:border-black transition-colors">
              <span className="text-xl">🔍</span>
              <input 
                type="text" 
                placeholder="输入客户姓名 / 手机号 / 报价单号搜索..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-transparent w-full font-bold outline-none text-gray-700 placeholder-gray-400"
              />
            </div>
          </div>

          {/* 卡片列表区 */}
          {filteredHistory.length === 0 ? (
            <div className="text-center py-20 text-gray-400 font-bold border-2 border-dashed border-gray-200 rounded-3xl">
              {isLoading ? '加载中...' : '没有找到匹配的报价记录'}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredHistory.map(quote => (
                <div key={quote.id} className="bg-white rounded-3xl p-6 border border-gray-100 shadow-sm hover:shadow-xl transition-all flex flex-col justify-between group">
                  <div>
                    {/* 卡片头部 */}
                    <div className="flex justify-between items-start mb-4 border-b border-gray-50 pb-4">
                      <div>
                        <div className="text-xs text-gray-400 font-mono mb-1">{quote.quote_no}</div>
                        <div className="font-black text-lg text-gray-900">
                          {quote.customer_name || '未填姓名'} 
                          <span className="text-sm text-gray-500 font-bold ml-2">{quote.customer_phone || ''}</span>
                        </div>
                      </div>
                      <span className="text-[10px] font-bold bg-amber-100 text-amber-700 px-2 py-1 rounded-full shrink-0">
                        {quote.status}
                      </span>
                    </div>
                    
                    {/* 基础信息 */}
                    <div className="space-y-2 mb-6">
                      <div className="text-sm flex items-start gap-2">
                        <span className="text-gray-300 shrink-0">📍</span>
                        <span className="text-gray-500 font-medium line-clamp-2 leading-tight">{quote.delivery_address || '未填写地址'}</span>
                      </div>
                     <div className="text-sm flex items-center gap-2">
                       <span className="text-gray-300 shrink-0">🕒</span>
                       <span className="text-gray-400 font-mono text-[10px]">
                        修改: {new Date(quote.updated_at || quote.created_at).toLocaleString('zh-CN', { hour12: false })}
                       </span>
                    </div>
                    </div>
                  </div>

                  {/* 价格与操作区 */}
                  <div>
                    <div className="flex justify-between items-end mb-5">
                      <div className="text-xs font-bold text-gray-400">金额总计</div>
                      <div className="flex flex-col items-end">
                        {/* 如果存在人工折扣价，则显示划线的原全案总价 */}
                        {quote.discount_final_price && (
                          <span className="line-through text-gray-400 text-xs font-bold mb-0.5">
                            ¥{parseFloat(quote.total_amount || 0).toFixed(0)}
                          </span>
                        )}
                        {/* 优先显示最终结算价，否则显示原总计 */}
                        <div className="text-2xl font-black text-rose-600">
                          ¥{quote.discount_final_price ? parseFloat(quote.discount_final_price).toFixed(0) : (quote.total_amount ? parseFloat(quote.total_amount).toFixed(0) : '0')}
                        </div>
                      </div>
                    </div>
                    
                    <div className="flex gap-2">
  <button 
    onClick={() => handleLoadQuoteForEditing(quote)}
    className="flex-1 bg-black text-white py-2.5 rounded-xl font-bold text-xs hover:bg-gray-800 transition-colors"
  >
    ✏️ 编辑
  </button>
  <button 
    onClick={() => handleDuplicateQuote(quote)}
    className="flex-1 bg-gray-100 text-gray-700 py-2.5 rounded-xl font-bold text-xs border border-gray-200 hover:bg-gray-200 transition-colors"
  >
    📄 复制
  </button>
    <button 
    onClick={() => handlePreviewQuote(quote)}
    className="flex-1 bg-white text-gray-700 py-2.5 rounded-xl font-bold text-xs border-2 border-gray-100 hover:border-gray-300 hover:bg-gray-50 transition-colors"
  >
    👀 查看
  </button>
  <button 
    onClick={() => handleDeleteQuote(quote.id)}
    className="px-3 bg-rose-50 text-rose-600 py-2.5 rounded-xl font-bold text-xs border border-rose-100 hover:bg-rose-100 transition-colors"
  >
    🗑️
  </button>
</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderAdmin = () => {
    return (
      <div className="flex h-screen bg-gray-100 font-sans overflow-hidden">
        {deleteConfirm.show && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center">
            <div className="bg-white p-6 rounded-xl max-w-sm shadow-xl border">
              <h3 className="text-lg font-black mb-2 text-rose-600">⚠️ 危险操作</h3>
              <p className="text-sm font-bold text-gray-600 mb-4">确定物理删除 [{deleteConfirm.name}] 吗？</p>
              <div className="flex gap-2 justify-end">
                <button onClick={() => setDeleteConfirm({show:false, table:'', id:null, name:''})} className="px-4 py-2 bg-gray-100 font-bold rounded-lg">取消</button>
                <button onClick={executeDelete} className="px-4 py-2 bg-rose-600 text-white font-bold rounded-lg">执行删除</button>
              </div>
            </div>
          </div>
        )}
        <div className="w-64 bg-gray-900 text-white flex flex-col z-20">
          <div className="p-6 border-b border-gray-800"><h1 className="text-2xl font-black">NOEY<span className="font-light text-gray-400"> System Hub</span></h1></div>
          <div className="flex-1 py-4">
            <button 
              onClick={() => setAdminView('upgrade')} 
              className={`w-full flex items-center h-12 px-6 gap-3 border-l-4 transition-colors ${adminView==='upgrade'?'border-amber-500 bg-gray-800 text-white':'border-transparent text-gray-400 hover:text-white'}`}
            >
              <span className="w-5 h-5 flex-shrink-0 flex items-center justify-center text-base leading-none">🔗</span>
              <span className="text-sm font-medium leading-none">工艺管理库</span>
            </button>
            
            <button 
              onClick={() => setAdminView('cabinet')} 
              className={`w-full flex items-center h-12 px-6 gap-3 border-l-4 transition-colors ${adminView==='cabinet'?'border-blue-500 bg-gray-800 text-white':'border-transparent text-gray-400 hover:text-white'}`}
            >
              <span className="w-5 h-5 flex-shrink-0 flex items-center justify-center text-base leading-none">🪑</span>
              <span className="text-sm font-medium leading-none">柜体基础库</span>
            </button>
            
            <button 
              onClick={() => setAdminView('door')} 
              className={`w-full flex items-center h-12 px-6 gap-3 border-l-4 transition-colors ${adminView==='door'?'border-indigo-500 bg-gray-800 text-white':'border-transparent text-gray-400 hover:text-white'}`}
            >
              <span className="w-5 h-5 flex-shrink-0 flex items-center justify-center text-base leading-none">🚪</span>
              <span className="text-sm font-medium leading-none">门板基础库</span>
            </button>
            
            <button 
              onClick={() => setAdminView('countertop')} 
              className={`w-full flex items-center h-12 px-6 gap-3 border-l-4 transition-colors ${adminView==='countertop'?'border-emerald-500 bg-gray-800 text-white':'border-transparent text-gray-400 hover:text-white'}`}
            >
              <span className="w-5 h-5 flex-shrink-0 flex items-center justify-center text-base leading-none">⬛</span>
              <span className="text-sm font-medium leading-none">台面基础库</span>
            </button>
            
            <button 
              onClick={() => setAdminView('rules')} 
              className={`w-full flex items-center h-12 px-6 gap-3 border-l-4 transition-colors ${adminView==='rules'?'border-rose-500 bg-gray-800 text-white':'border-transparent text-gray-400 hover:text-white'}`}
            >
              <span className="w-5 h-5 flex-shrink-0 flex items-center justify-center text-base leading-none">⚙️</span>
              <span className="text-sm font-medium leading-none">计价参数规则</span>
            </button>
            
            <button 
              onClick={() => setAdminView('security')} 
              className={`w-full flex items-center h-12 px-6 gap-3 border-l-4 transition-colors ${adminView==='security'?'border-purple-500 bg-gray-800 text-white':'border-transparent text-gray-400 hover:text-white'}`}
            >
              <span className="w-5 h-5 flex-shrink-0 flex items-center justify-center text-base leading-none">🔐</span>
              <span className="text-sm font-medium leading-none">账号安全</span>
            </button>
          </div>
          <div className="p-4 border-t border-gray-800"><button onClick={() => {setCurrentUser(null); setCurrentView('home');}} className="w-full bg-gray-800 py-2 rounded font-bold text-sm text-gray-400 hover:text-white hover:bg-rose-600">退出返回</button></div>
        </div>

        <div className="flex-1 overflow-y-auto p-8 relative">
          {adminView === 'upgrade' && (
            <div className="max-w-5xl space-y-6">
              <h2 className="text-2xl font-black">升级工艺管理</h2>
              <form onSubmit={handleSaveUpgrade} className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
                <div className="grid grid-cols-4 gap-4 mb-4">
                  <div className="col-span-2"><label className="text-xs font-bold text-gray-500">工艺名称</label><input required value={upgradeForm.name} onChange={e=>setUpgradeForm({...upgradeForm, name:e.target.value})} className="w-full border-2 p-2 rounded-lg font-bold mt-1" /></div>
                  <div className="col-span-2"><label className="text-xs font-bold text-gray-500">分类</label><select value={upgradeForm.upgrade_category} onChange={e=>setUpgradeForm({...upgradeForm, upgrade_category:e.target.value})} className="w-full border-2 p-2 rounded-lg mt-1 font-bold"><option>门板升级</option><option>五金系统</option><option>灯光系统</option><option>木作工艺</option><option>其他</option></select></div>
                </div>
                <div className="grid grid-cols-4 gap-4 mb-4 bg-gray-50 p-4 rounded-lg">
                  <div><label className="text-xs font-bold text-blue-700">提取图纸计价法</label><select value={upgradeForm.calculation_type} onChange={e=>setUpgradeForm({...upgradeForm, calculation_type:e.target.value})} className="w-full border-2 border-blue-200 p-2 rounded-lg font-bold text-blue-900 mt-1"><option>按面积㎡</option><option>按延米</option><option>按个</option><option>按套</option><option>按扇</option><option>按组</option><option>按柜宽自动算</option><option>超额抽屉规则</option><option>人工直接输金额</option></select></div>
                  <div><label className="text-xs font-bold text-gray-500">计价单位</label><input required placeholder="如: ㎡/个/套/m" value={upgradeForm.unit} onChange={e=>setUpgradeForm({...upgradeForm, unit:e.target.value})} className="w-full border-2 p-2 rounded-lg font-bold mt-1" /></div>
                  <div><label className="text-xs font-bold text-gray-500">系统原价 (元)</label><input type="number" required value={upgradeForm.unit_price} onChange={e=>setUpgradeForm({...upgradeForm, unit_price:e.target.value})} className="w-full border-2 p-2 rounded-lg font-black mt-1" /></div>
                  <div>
                    <label className="text-xs font-bold text-amber-700">价格影响逻辑引擎</label>
                    <select value={upgradeForm.upgrade_effect_type} onChange={e=>setUpgradeForm({...upgradeForm, upgrade_effect_type:e.target.value})} className="w-full border-2 border-amber-200 p-2 rounded-lg font-bold text-amber-900 mt-1">
                      <option value="add_cost">追加费用</option><option value="replace">替换(需处理底价)</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4 mb-4">
                  <div><label className="text-xs font-bold text-gray-500">特殊工艺备注提示</label><input value={upgradeForm.description || ''} onChange={e=>setUpgradeForm({...upgradeForm, description:e.target.value})} className="w-full border-2 p-2 rounded-lg font-bold mt-1" /></div>
                  <div><label className="text-xs font-bold text-rose-600">限制：最低起算量</label><input type="number" step="0.01" value={upgradeForm.minimum_quantity} onChange={e=>setUpgradeForm({...upgradeForm, minimum_quantity:e.target.value})} className="w-full border-2 border-rose-200 p-2 rounded-lg font-black text-rose-700 mt-1 bg-rose-50" /></div>
                </div>
                <div className="flex justify-end gap-4 items-center pt-2 border-t border-gray-100">
                  {editId && (
                    <button type="button" onClick={() => {
                        setEditId(null);
                        setUpgradeForm({ name: '', upgrade_category: '门板升级', calculation_type: '按面积㎡', upgrade_effect_type: 'add_cost', replace_calculation_mode: 'full_price', unit: '㎡', unit_price: '', sort_order: 0, status: true, description: '', combo_type: 'single', minimum_quantity: 0, combo_children: [] });
                      }} className="bg-gray-100 text-gray-600 px-6 py-2 rounded-lg font-bold hover:bg-gray-200">
                      取消并返回新增
                    </button>
                  )}
                  <button type="submit" className="bg-black text-white px-8 py-2 rounded-lg font-bold shadow-lg hover:shadow-xl">{editId ? '保存当前修改' : '确认新增工艺'}</button>
                </div>
              </form>

              {/* 【V4.08 独立二级工艺面板】：支持新增与编辑 */}
              {editId && (
                <div className="mt-8 bg-blue-50/50 p-6 rounded-2xl border-2 border-blue-100">
                  <div className="flex items-center justify-between mb-4 border-b border-blue-200 pb-2">
                    <div className="flex items-center gap-2">
                      <span className="text-lg">🔗</span>
                      <h3 className="text-lg font-black text-blue-900">[{upgradeForm.name}] 专属附属计价项目</h3>
                    </div>
                    {editSubId && (
                       <button onClick={() => { setEditSubId(null); setSubUpgradeForm({ name: '', calculation_type: '按数量', unit: '', unit_price: '', minimum_quantity: 0, description: '' }); }} className="text-xs font-bold text-gray-500 hover:text-black">取消当前修改</button>
                    )}
                  </div>
                  
                  {/* 编辑/新增表单 */}
                  <form onSubmit={handleSaveSubUpgrade} className="flex flex-wrap items-start gap-3 mb-6 bg-white p-4 rounded-xl border border-blue-100 shadow-sm">
                    <div className="flex-1 min-w-[200px]">
                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">附属工艺名称</label>
                      <input required value={subUpgradeForm.name} onChange={e=>setSubUpgradeForm({...subUpgradeForm, name:e.target.value})} placeholder="如: 玻璃门拉手" className="w-full border-2 border-gray-200 p-2 rounded-lg font-bold text-sm mt-1 focus:border-blue-400" />
                    </div>
                    <div className="w-24">
                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">单价 (元)</label>
                      <input required type="number" step="0.01" value={subUpgradeForm.unit_price} onChange={e=>setSubUpgradeForm({...subUpgradeForm, unit_price:e.target.value})} className="w-full border-2 border-gray-200 p-2 rounded-lg font-black text-rose-600 text-sm mt-1" />
                    </div>
                    <div className="w-24">
                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">计价单位</label>
                      <input required value={subUpgradeForm.unit} onChange={e=>setSubUpgradeForm({...subUpgradeForm, unit:e.target.value})} placeholder="如: 个" className="w-full border-2 border-gray-200 p-2 rounded-lg font-bold text-sm mt-1" />
                    </div>
                    <div className="w-24">
                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">起算量</label>
                      <input type="number" step="0.01" value={subUpgradeForm.minimum_quantity} onChange={e=>setSubUpgradeForm({...subUpgradeForm, minimum_quantity:e.target.value})} className="w-full border-2 border-blue-200 bg-blue-50 p-2 rounded-lg font-black text-blue-800 text-sm mt-1" />
                    </div>
                    <div className="w-full">
                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">特殊说明 (可选)</label>
                      <input value={subUpgradeForm.description || ''} onChange={e=>setSubUpgradeForm({...subUpgradeForm, description:e.target.value})} placeholder="工艺备注提示" className="w-full border-2 border-gray-100 p-2 rounded-lg font-medium text-sm mt-1" />
                    </div>
                    <div className="w-full flex justify-end mt-2">
                       <button type="submit" className="bg-blue-600 text-white px-8 py-2 rounded-lg font-bold text-sm hover:bg-blue-700 shadow-md">{editSubId ? '保存二级工艺修改' : '+ 确认添加二级工艺'}</button>
                    </div>
                  </form>

                  {/* 专属子工艺列表 */}
                  <div className="bg-white rounded-xl border border-gray-100 overflow-hidden shadow-sm">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-gray-50 text-xs text-gray-500 border-b border-gray-100">
                        <tr><th className="p-3">附属项目名称</th><th className="p-3">单价</th><th className="p-3 text-center">起算量</th><th className="p-3 text-right">操作</th></tr>
                      </thead>
                      <tbody className="divide-y divide-gray-50">
                        {subUpgrades.filter(sub => sub.parent_upgrade_id === editId).length === 0 ? (
                          <tr><td colSpan="4" className="p-6 text-center text-gray-400 font-bold text-xs">尚无专属附属工艺</td></tr>
                        ) : (
                          subUpgrades.filter(sub => sub.parent_upgrade_id === editId).map(sub => (
                            <tr key={sub.id} className="hover:bg-gray-50/50">
                              <td className="p-3 font-bold text-gray-800">
                                ↳ {sub.name}
                                {sub.description && <div className="text-[10px] text-gray-400 font-normal mt-0.5">{sub.description}</div>}
                              </td>
                              <td className="p-3 font-black text-rose-600">¥{sub.unit_price} / {sub.unit}</td>
                              <td className="p-3 text-center font-bold text-blue-600">{sub.minimum_quantity > 0 ? sub.minimum_quantity : '-'}</td>
                              <td className="p-3 text-right">
                                <button onClick={() => { setEditSubId(sub.id); setSubUpgradeForm(sub); }} className="text-blue-500 hover:text-blue-700 font-bold text-xs px-2 py-1 mr-2">编辑</button>
                                <button onClick={() => handleDeleteSubUpgrade(sub.id)} className="text-rose-500 hover:text-rose-700 font-bold text-xs bg-rose-50 px-2 py-1 rounded">删除</button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 【新增】：工艺列表顶部搜索框 */}
              <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-200 mt-6 mb-6">
                <div className="flex items-center gap-3 bg-gray-50 px-4 py-2 rounded-xl border border-gray-100 focus-within:border-black transition-colors">
                  <span className="text-lg">🔍</span>
                  <input 
                    type="text" 
                    placeholder="搜索工艺名称或分类 (如: 抽屉 / 门板)..." 
                    value={adminUpgradeSearch} 
                    onChange={e => setAdminUpgradeSearch(e.target.value)} 
                    className="w-full bg-transparent outline-none font-bold text-gray-700 placeholder-gray-400" 
                  />
                </div>
              </div>

              {/* 【新增】：动态分类区块渲染逻辑 */}
              {(() => {
                // 1. 根据搜索框过滤全局数据
                const searchLower = adminUpgradeSearch.toLowerCase();
                const filteredAdminUpgrades = upgrades.filter(u => {
                  if (!searchLower) return true;
                  const matchName = u.name?.toLowerCase().includes(searchLower);
                  const matchCat = u.upgrade_category?.toLowerCase().includes(searchLower);
                  return matchName || matchCat;
                });

                // 2. 动态提取存在的分类，并保持优雅的默认排序
                const predefinedOrder = ['门板升级', '五金系统', '灯光系统', '木作工艺', '其他'];
                const dynamicCats = Array.from(new Set(filteredAdminUpgrades.map(u => u.upgrade_category || '其他')));
                const displayCategories = predefinedOrder.filter(c => dynamicCats.includes(c)).concat(dynamicCats.filter(c => !predefinedOrder.includes(c)));

                // 3. 循环渲染分类区块
                return displayCategories.map(cat => {
                  const catItems = filteredAdminUpgrades.filter(u => (u.upgrade_category || '其他') === cat);
                  if (catItems.length === 0) return null; // 隐藏无数据的分类

                  return (
                    <div key={cat} className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden mb-6">
                      <div className="bg-gray-50 border-b border-gray-200 p-4 flex justify-between items-center">
                        <h3 className="font-black text-gray-800 text-lg">{cat} <span className="text-gray-400 text-sm font-bold ml-2">({catItems.length}项)</span></h3>
                      </div>
                      <table className="w-full text-left text-sm">
                      <thead className="bg-white text-xs text-gray-400 border-b">
                          <tr>
                            <th className="p-4 font-bold w-16">序号</th>
                            <th className="p-4 font-bold w-1/3">名称</th>
                            <th className="p-4 font-bold">单价</th>
                            <th className="p-4 font-bold">逻辑</th>
                            <th className="p-4 font-bold">操作</th>
                          </tr>
                        </thead>
                        <tbody>
                          {catItems.map((u, index) => (
                            <tr 
                              key={u.id} 
                              draggable
                              onDragStart={(e) => {
                                // 【修复 2】：记录被拖拽项目的真实 ID
                                e.dataTransfer.setData('dragId', u.id);
                              }}
                              onDragOver={(e) => e.preventDefault()}
                              onDrop={async (e) => {
                                e.preventDefault();
                                const dragId = e.dataTransfer.getData('dragId');
                                if (!dragId || dragId === u.id) return;
                                
                                // 【修复 2】：操作全局 upgrades 数组进行真实重排
                                const newList = [...upgrades];
                                const dragIdx = newList.findIndex(item => item.id === dragId);
                                const dropIdx = newList.findIndex(item => item.id === u.id);
                                
                                if (dragIdx === -1 || dropIdx === -1) return;
                                
                                const [removed] = newList.splice(dragIdx, 1);
                                newList.splice(dropIdx, 0, removed);
                                
                                // 核心：立刻更新 React 状态，UI 瞬间改变
                                setUpgrades(newList);
                                
                                // 后台静默持久化更新 sort_order
                                try {
                                   const updates = newList.map((item, i) => ({ id: item.id, sort_order: i }));
                                   for (const item of updates) {
                                      await supabase.from('upgrade_items').update({ sort_order: item.sort_order }).eq('id', item.id);
                                   }
                                   toast.success('排序已保存生效');
                                } catch (error) {
                                   toast.error('排序保存失败');
                                }
                              }}
                              className="border-b border-gray-50 hover:bg-gray-50/50 transition-colors cursor-move"
                            >
                              <td className="p-4 font-mono text-gray-400 font-bold">{String(index + 1).padStart(2, '0')}</td>
                              <td className="p-4 font-black text-gray-800">{u.name}</td>
                              <td className="p-4 font-black text-rose-600">¥{u.unit_price}</td>
                              <td className="p-4"><span className="bg-gray-100 text-gray-600 px-2 py-1 rounded text-xs font-bold">{u.upgrade_effect_type}</span></td>
                              <td className="p-4 flex gap-4 font-bold">
                                <button onClick={() => {setEditId(u.id); setUpgradeForm(u);}} className="text-blue-600 hover:text-blue-800">编辑</button>
                                <button onClick={() => handleToggleUpgradeStatus(u)} className={u.status ? 'text-amber-500 hover:text-amber-700' : 'text-emerald-500 hover:text-emerald-700'}>{u.status ? '停用' : '启用'}</button>
                                <button onClick={() => triggerDelete('upgrade_items', u.id, u.name)} className="text-rose-600 hover:text-rose-800">删除</button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                });
              })()}
            </div>
          )}
          {/* Cabinet Admin View */}
          {adminView === 'cabinet' && (
            <div className="max-w-4xl space-y-6">
              <h2 className="text-2xl font-black">柜体基础材料</h2>
              <form onSubmit={handleSaveCabinet} className="bg-white p-6 rounded-xl shadow-sm flex gap-4 items-end">
                <div className="flex-1"><label className="text-xs font-bold text-gray-500">材料名</label><input required value={cabinetForm.name} onChange={e=>setCabinetForm({...cabinetForm, name:e.target.value})} className="w-full border-2 p-2 rounded-lg font-bold" /></div>
                <div>
                  <label className="text-xs font-bold text-gray-500">材料类型</label>
                  <select value={cabinetForm.material_type || 'panel'} onChange={e=>setCabinetForm({...cabinetForm, material_type:e.target.value})} className="w-full border-2 p-2 rounded-lg font-bold">
                    <option value="panel">板式</option>
                    <option value="stone">石材</option>
                  </select>
                </div>
                <div><label className="text-xs font-bold text-gray-500">基准价</label><input type="number" required value={cabinetForm.base_price} onChange={e=>setCabinetForm({...cabinetForm, base_price:e.target.value})} className="w-full border-2 p-2 rounded-lg font-black w-24" /></div>
                <div><label className="text-xs font-bold text-gray-500">浅柜价</label><input type="number" required value={cabinetForm.shallow_price} onChange={e=>setCabinetForm({...cabinetForm, shallow_price:e.target.value})} className="w-full border-2 p-2 rounded-lg font-bold w-24" /></div>
                <div><label className="text-xs font-bold text-gray-500">无门系数</label><input type="number" step="0.01" required value={cabinetForm.no_door_factor} onChange={e=>setCabinetForm({...cabinetForm, no_door_factor:e.target.value})} className="w-full border-2 p-2 rounded-lg font-bold w-24" /></div>
                <button type="submit" className="bg-black text-white px-6 py-2 rounded-lg font-bold h-[42px]">{editId ? '保存' : '新增'}</button>
              </form>
              <div className="bg-white rounded-xl shadow-sm border overflow-hidden">
                <table className="w-full text-left text-sm font-bold"><thead className="bg-gray-50 text-xs text-gray-500 border-b">
                    <tr><th className="p-3 w-16">序号</th><th className="p-3">材料名称</th><th className="p-3">类型</th><th className="p-3">基准价</th><th className="p-3">浅柜价</th><th className="p-3">操作</th></tr>
                  </thead>
                  <tbody>
                    {cabinets.map((c, index) => (
                      <tr 
                        key={c.id} 
                        draggable
                        onDragStart={(e) => handleSharedDragStart(e, index)}
                        onDragEnd={handleSharedDragEnd}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => handleSharedDrop(cabinets, setCabinets, 'materials_cabinet', e, index)}
                        className="border-b hover:bg-gray-50 cursor-move transition-colors"
                      >
                        <td className="p-3 font-mono text-gray-400 cursor-move">☰ {String(index + 1).padStart(2, '0')}</td>
                        <td className="p-3 text-gray-800">{c.name}</td>
                        <td className="p-3 text-gray-500">{c.material_type === 'stone' ? '石材' : '板式'}</td>
                        <td className="p-3 text-rose-600">¥{c.base_price}</td><td className="p-3">¥{c.shallow_price}</td>
                        <td className="p-3"><button onClick={() => {setEditId(c.id); setCabinetForm(c);}} className="text-blue-600 mr-4">编辑</button><button onClick={() => triggerDelete('materials_cabinet', c.id, c.name)} className="text-rose-600">删除</button></td>
                      </tr>
                    ))}
                  </tbody>                
                </table>
              </div>
            </div>
          )}
                {/* Door Admin View */}
          {adminView === 'door' && (
            <div className="max-w-4xl space-y-6">
              <h2 className="text-2xl font-black">门板基础材料</h2>
                <form onSubmit={handleSaveDoor} className="bg-white p-6 rounded-xl shadow-sm flex gap-4 items-end">
                <div className="flex-1"><label className="text-xs font-bold text-gray-500">门板库名称</label><input required value={doorForm.name} onChange={e=>setDoorForm({...doorForm, name:e.target.value})} className="w-full border-2 p-2 rounded-lg font-bold" /></div>
                <div>
                  <label className="text-xs font-bold text-gray-500">门板分类</label>
                  <select value={doorForm.door_type} onChange={e=>setDoorForm({...doorForm, door_type:e.target.value})} className="w-full border-2 p-2 rounded-lg font-bold">
                    <option>双饰面</option><option>吸塑</option><option>PET</option><option>烤漆</option><option>实木</option><option>玻璃框</option><option>铝蜂窝</option>
                  </select>
                </div>
                <div className="flex-1"><label className="text-xs font-bold text-gray-500">系统默认表面工艺</label><input value={doorForm.surface_finish || ''} onChange={e=>setDoorForm({...doorForm, surface_finish:e.target.value})} placeholder="例如: 亮光/肤感" className="w-full border-2 p-2 rounded-lg font-bold" /></div>
                <div><label className="text-xs font-bold text-gray-500">基准价</label><input type="number" required value={doorForm.base_price} onChange={e=>setDoorForm({...doorForm, base_price:e.target.value})} className="w-full border-2 p-2 rounded-lg font-black w-24" /></div>
                <button type="submit" className="bg-black text-white px-6 py-2 rounded-lg font-bold h-[42px]">{editId ? '保存' : '新增'}</button>
              </form>
              <div className="bg-white rounded-xl shadow-sm border overflow-hidden">
                <table className="w-full text-left text-sm font-bold">
                  <thead className="bg-gray-50 text-xs text-gray-500 border-b">
                    <tr><th className="p-3 w-16">序号</th><th className="p-3">材料名称</th><th className="p-3">门板分类</th><th className="p-3">默认表面工艺</th><th className="p-3">价格</th><th className="p-3">操作</th></tr>
                  </thead>
                  <tbody>
                    {doors.map((d, index) => (
                      <tr 
                        key={d.id} 
                        draggable
                        onDragStart={(e) => handleSharedDragStart(e, index)}
                        onDragEnd={handleSharedDragEnd}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => handleSharedDrop(doors, setDoors, 'materials_door', e, index)}
                        className="border-b hover:bg-gray-50 cursor-move transition-colors"
                      >
                        <td className="p-3 font-mono text-gray-400 cursor-move">☰ {String(index + 1).padStart(2, '0')}</td>
                        <td className="p-3 text-gray-800">{d.name}</td><td className="p-3 text-gray-500">{d.door_type}</td><td className="p-3 text-gray-500">{d.surface_finish || '-'}</td>
                        <td className="p-3 text-rose-600">¥{d.base_price}</td>
                        <td className="p-3"><button onClick={() => {setEditId(d.id); setDoorForm(d);}} className="text-blue-600 mr-4">编辑</button><button onClick={() => triggerDelete('materials_door', d.id, d.name)} className="text-rose-600">删除</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {adminView === 'countertop' && (
            <div className="max-w-5xl space-y-6">
              <h2 className="text-2xl font-black">台面基础库</h2>
              <form onSubmit={handleSaveCountertop} className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
                <div className="grid grid-cols-5 gap-4">
                  <div className="col-span-2"><label className="text-xs font-bold text-gray-500">类型(名称)</label><input required value={countertopForm.name} onChange={e=>setCountertopForm({...countertopForm, name:e.target.value})} className="w-full border-2 p-2 rounded-lg font-bold mt-1" /></div>
                  <div><label className="text-xs font-bold text-gray-500">材质</label><select value={countertopForm.material_type} onChange={e=>setCountertopForm({...countertopForm, material_type:e.target.value})} className="w-full border-2 p-2 rounded-lg font-bold mt-1"><option>石英石</option><option>岩板</option><option>人造石</option><option>大理石</option></select></div>
                  <div><label className="text-xs font-bold text-gray-500">厚度</label><input value={countertopForm.thickness || ''} onChange={e=>setCountertopForm({...countertopForm, thickness:e.target.value})} placeholder="如: 15mm" className="w-full border-2 p-2 rounded-lg font-bold mt-1" /></div>
                  <div><label className="text-xs font-bold text-gray-500">计价单位</label><select value={countertopForm.unit} onChange={e=>setCountertopForm({...countertopForm, unit:e.target.value})} className="w-full border-2 p-2 rounded-lg font-bold mt-1"><option value="m">m (延米)</option><option value="㎡">㎡</option></select></div>
                </div>
                <div className="flex gap-4 mt-4 items-end">
                  <div className="w-32"><label className="text-xs font-bold text-gray-500">基准单价</label><input type="number" required value={countertopForm.unit_price} onChange={e=>setCountertopForm({...countertopForm, unit_price:e.target.value})} className="w-full border-2 p-2 rounded-lg font-black mt-1" /></div>
                  <div className="flex-1"><label className="text-xs font-bold text-gray-500">品牌 (可选)</label><input value={countertopForm.brand} onChange={e=>setCountertopForm({...countertopForm, brand:e.target.value})} className="w-full border-2 p-2 rounded-lg font-bold mt-1" /></div>
                  <div className="flex-1"><label className="text-xs font-bold text-gray-500">备注</label><input value={countertopForm.description} onChange={e=>setCountertopForm({...countertopForm, description:e.target.value})} className="w-full border-2 p-2 rounded-lg font-bold mt-1" /></div>
                  {editId && <button type="button" onClick={() => {setEditId(null); setCountertopForm({ name: '', material_type: '石英石', unit: 'm', unit_price: '', brand: '', thickness: '', description: '' });}} className="bg-gray-100 text-gray-600 px-6 py-2 rounded-lg font-bold h-[42px]">取消</button>}
                  <button type="submit" className="bg-black text-white px-8 py-2 rounded-lg font-bold h-[42px]">{editId ? '保存修改' : '新增台面'}</button>
                </div>
              </form>
             <div className="bg-white rounded-xl shadow-sm border overflow-hidden">
                <table className="w-full text-left text-sm">
                  <thead className="bg-gray-50 text-xs text-gray-500 border-b"><tr><th className="p-3">名称</th><th className="p-3">材质</th><th className="p-3">单位</th><th className="p-3">单价</th><th className="p-3">品牌/厚度</th><th className="p-3">操作</th></tr></thead>
                  <tbody>
                    {countertopItems.map((item, index) => (
                      <tr 
                        key={item.id} 
                        draggable
                        onDragStart={(e) => handleSharedDragStart(e, index)}
                        onDragEnd={handleSharedDragEnd}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => handleSharedDrop(countertopItems, setCountertopItems, 'countertop_items', e, index)}
                        className="border-b hover:bg-gray-50 cursor-move transition-colors"
                      >
                        <td className="p-3 font-bold cursor-move text-gray-700">☰ {item.name}</td>
                        <td className="p-3">{item.material_type}</td><td className="p-3">{item.unit}</td><td className="p-3 font-black text-rose-600">¥{item.unit_price}</td><td className="p-3 text-gray-500">{item.brand} {item.thickness}</td>
                        <td className="p-3">
                           <button onClick={() => {setEditId(item.id); setCountertopForm(item);}} className="text-blue-600 font-bold mr-3">编辑</button>
                           <button onClick={() => triggerDelete('countertop_items', item.id, item.name)} className="text-rose-600 font-bold">删除</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Rules Admin View */}
          {adminView === 'rules' && (
             <div className="max-w-2xl space-y-6">
               <h2 className="text-2xl font-black">计价参数规则</h2>
               <form onSubmit={handleSaveRules} className="bg-white p-8 rounded-xl shadow-sm border space-y-6 font-bold">
                 
                 {/* 深度规则区 */}
                 <div className="space-y-4">
                   <h3 className="text-sm uppercase tracking-widest text-gray-400 border-b pb-2">深度规则参数</h3>
                   <div><label className="block text-sm text-gray-500 mb-1">标准深度阈值 (mm)</label><input type="number" value={rules.standard_depth} onChange={e=>setRules({...rules, standard_depth:e.target.value})} className="w-full border-2 p-2 rounded-lg" /></div>
                   <div><label className="block text-sm text-gray-500 mb-1">浅柜判定界限 (mm)</label><input type="number" value={rules.shallow_depth} onChange={e=>setRules({...rules, shallow_depth:e.target.value})} className="w-full border-2 p-2 rounded-lg" /></div>
                 </div>

                 {/* 计价尺寸阈值区 */}
                 <div className="space-y-4 mt-6">
                   <h3 className="text-sm uppercase tracking-widest text-gray-400 border-b pb-2">面积与起算量阈值</h3>
                   <div><label className="block text-sm text-gray-500 mb-1">高度分水岭：投影面积与延米的判定界限 (mm)</label><input type="number" value={rules.height_threshold} onChange={e=>setRules({...rules, height_threshold:e.target.value})} className="w-full border-2 p-2 rounded-lg" /></div>
                   
                   <div className="grid grid-cols-2 gap-4">
                     <div>
                       <label className="block text-sm text-gray-500 mb-1">全局最低起算面积 (㎡)</label>
                       <input type="number" step="0.01" value={rules.minimum_area} onChange={e=>setRules({...rules, minimum_area:parseFloat(e.target.value) || 0})} className="w-full border-2 border-blue-200 bg-blue-50 p-2 rounded-lg" />
                       <div className="text-xs text-gray-400 mt-1 font-normal">若实际计算 &lt; 此值，则按此值计价。</div>
                     </div>
                     <div>
                       <label className="block text-sm text-gray-500 mb-1">全局最低起算延米宽 (mm)</label>
                       <input type="number" value={rules.minimum_width} onChange={e=>setRules({...rules, minimum_width:parseFloat(e.target.value) || 0})} className="w-full border-2 border-blue-200 bg-blue-50 p-2 rounded-lg" />
                       <div className="text-xs text-gray-400 mt-1 font-normal">若实际计算 &lt; 此宽，则按此宽计算延米。</div>
                     </div>
                   </div>
                 </div>
                 {/* 【新增】：独立定制板件计价参数区（与定制柜参数彻底隔离） */}
                  <div className="space-y-4 mt-6">
                    <h3 className="text-sm uppercase tracking-widest text-gray-400 border-b pb-2">独立定制板件计价参数</h3>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm text-gray-500 mb-1">定制板件最低计价面积 (㎡)</label>
                        <input 
                          type="number" 
                          step="0.01" 
                          min="0"
                          value={rules.panel_min_area ?? 0.1} 
                          onChange={e => setRules({ ...rules, panel_min_area: parseFloat(e.target.value) || 0 })} 
                          className="w-full border-2 border-emerald-200 bg-emerald-50 p-2 rounded-lg font-black text-emerald-900" 
                        />
                        <div className="text-xs text-gray-400 mt-1 font-normal">
                          仅对「独立定制板件」生效，每块板件单独套用（默认 0.1㎡），不影响空间柜体最低计价规则。
                        </div>
                      </div>
                    </div>
                  </div>

                 {/* 特殊加价逻辑区 */}
                 <div className="space-y-4 mt-6">
                   <h3 className="text-sm uppercase tracking-widest text-gray-400 border-b pb-2">特殊加价逻辑</h3>
                   <div className="flex items-center gap-2 p-4 bg-gray-50 rounded-lg border">
                     <input type="checkbox" checked={rules.depth_overage_enabled} onChange={e=>setRules({...rules, depth_overage_enabled:e.target.checked})} className="w-5 h-5 accent-black" />
                     <label className="text-sm font-bold text-gray-800">启用超深自动加价逻辑 (按深度比例计算)</label>
                   </div>
                   <div>
                     <label className="block text-sm text-gray-500 mb-1">超深计算模式 (未来预留)</label>
                     <select disabled value={rules.depth_calculation_mode} className="w-full border-2 p-2 rounded-lg bg-gray-100 text-gray-400 font-bold">
                       <option value="ratio">按深度比例计算 (Ratio)</option>
                     </select>
                   </div>
                 </div>

                {/* 报价条款配置区 */}
                 <div className="space-y-4 mt-6">
                   <h3 className="text-sm uppercase tracking-widest text-gray-400 border-b pb-2">报价条款与合同模板</h3>
                   <div>
                     <label className="block text-sm text-gray-500 mb-1">通用报价条款说明 (修改后将自动应用于新生成的报价单)</label>
                     <textarea 
                       rows="12" 
                       value={rules.terms_template || ''} 
                       onChange={e=>setRules({...rules, terms_template:e.target.value})} 
                       className="w-full border-2 p-3 rounded-lg text-xs leading-relaxed bg-gray-50 focus:bg-white" 
                       placeholder="如果不填，系统将使用硬编码的默认标准条款..." 
                     />
                   </div>
                 </div>

                 <button type="submit" className="w-full bg-black text-white p-3 rounded-lg font-black mt-8 text-lg shadow-lg hover:shadow-xl transition-shadow">保存并更新全局规则</button>
               </form>
             </div>
          )}
          {/* Security Admin View (修改密码) */}
          {adminView === 'security' && (
             <div className="max-w-md space-y-6">
               <h2 className="text-2xl font-black">账号安全</h2>
               
               {/* 【新增】：01｜系统入口密码管理 */}
               <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
                 <h3 className="text-lg font-black mb-1">01｜系统入口密码</h3>
                 <p className="text-xs text-rose-600 font-bold mb-4">⚠️ 修改成功后，全网旧设备授权将立即失效，需重新登录。</p>
                 
                 <div className="space-y-4">
                   <input type="password" id="newInternalPwd" placeholder="新系统入口密码" className="w-full border-2 p-3 rounded-lg font-bold bg-gray-50 focus:bg-white" />
                   <input type="password" id="confirmInternalPwd" placeholder="再次确认新密码" className="w-full border-2 p-3 rounded-lg font-bold bg-gray-50 focus:bg-white" />
                   <button onClick={async () => {
                     const p1 = document.getElementById('newInternalPwd').value;
                     const p2 = document.getElementById('confirmInternalPwd').value;
                     if (!p1 || p1 !== p2) return toast.error("两次密码输入不一致或为空");
                     
                     // 执行密码更新 RPC (包含自动将 session 版本号递增的安全策略)
                     const { error } = await supabase.rpc('update_internal_password', { new_pwd: p1 });
                     if (error) {
                        toast.error("修改失败: " + error.message);
                     } else {
                        toast.success("入口密码已更新，旧会话已彻底撤销");
                        document.getElementById('newInternalPwd').value = '';
                        document.getElementById('confirmInternalPwd').value = '';
                     }
                   }} className="w-full bg-black text-white p-3 rounded-lg font-bold shadow-lg hover:shadow-xl transition-all">
                     确认更新系统密码
                   </button>
                 </div>
               </div>

               {/* 【保留】：02｜后台管理员账号安全 */}
               <form onSubmit={handleChangePassword} className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
                 <h3 className="text-lg font-bold mb-4">02｜后台管理员密码 (System Hub)</h3>
                 <div className="space-y-4">
                   <input 
                     type="password" 
                     placeholder="当前管理员密码" 
                     value={passwordForm.oldPassword} 
                     onChange={e => setPasswordForm({...passwordForm, oldPassword: e.target.value})} 
                     className="w-full border-2 p-3 rounded-lg font-bold bg-gray-50 focus:bg-white transition-colors" 
                   />
                   <input 
                     type="password" 
                     placeholder="新管理员密码" 
                     value={passwordForm.newPassword} 
                     onChange={e => setPasswordForm({...passwordForm, newPassword: e.target.value})} 
                     className="w-full border-2 p-3 rounded-lg font-bold bg-gray-50 focus:bg-white transition-colors" 
                   />
                   <input 
                     type="password" 
                     placeholder="确认新管理员密码" 
                     value={passwordForm.confirmPassword} 
                     onChange={e => setPasswordForm({...passwordForm, confirmPassword: e.target.value})} 
                     className="w-full border-2 p-3 rounded-lg font-bold bg-gray-50 focus:bg-white transition-colors" 
                   />
                 </div>
                 <button 
                   type="submit" 
                   disabled={isLoading}
                   className="mt-6 w-full bg-black text-white p-3 rounded-lg font-bold shadow-lg hover:shadow-xl transition-all disabled:opacity-50"
                 >
                   {isLoading ? '提交中...' : '确认修改'}
                 </button>
               </form>
             </div>
          )}
        </div>
      </div>
    );
  };

  const renderAdminLogin = () => (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 font-sans">
      <div className="bg-white p-8 rounded-2xl shadow-xl w-96 border">
        <h2 className="text-2xl font-black mb-8 text-center">NOEY<span className="font-light"> System Hub</span></h2>
        
        {/* 【安全优化】：移除 placeholder 中的明文账号密码 */}
        <input type="text" placeholder="请输入账号" value={adminLoginForm.username} onChange={e=>setAdminLoginForm({...adminLoginForm, username:e.target.value})} className="w-full border-2 p-3 rounded-xl mb-4 font-bold" />
        <input type="password" placeholder="请输入密码" value={adminLoginForm.password} onChange={e=>setAdminLoginForm({...adminLoginForm, password:e.target.value})} className="w-full border-2 p-3 rounded-xl mb-6 font-bold" />
        
        <button onClick={handleAdminLogin} className="w-full bg-black text-white p-3 rounded-xl font-bold">登录控制台</button>
        <button onClick={() => setCurrentView('home')} className="w-full mt-4 text-sm font-bold text-gray-400 hover:text-black">← 返回</button>
      </div>
    </div>
  );

// ==========================================
  // 【核心修复】：全局路由与安全门卫引擎
  // ==========================================
  const renderActiveView = () => {
    if (isInitializing || internalAuth.isChecking) {
      return (
        <div className="w-screen h-screen flex flex-col items-center justify-center bg-gray-50 text-gray-400 font-sans">
          <div className="w-8 h-8 border-4 border-gray-300 border-t-black rounded-full animate-spin mb-4"></div>
          <div className="text-xs font-bold tracking-widest uppercase">Loading...</div>
        </div>
      );
    }

   // 客户分享端绝对放行，移交至弱网强容错组件
    if (currentView === 'client') {
      return <QuoteClientStandalone quoteId={clientQuoteId} supabase={supabase} NativeSignaturePad={NativeSignaturePad} DEFAULT_TERMS={DEFAULT_TERMS} />;
    }
    // 2. 内部安全网关拦截：未认证强制回退到入口组件
    if (!internalAuth.isAuthenticated) {
      return <InternalLogin onLoginSuccess={() => setInternalAuth({ isAuthenticated: true, isChecking: false })} />;
    }

    // 3. 受保护的内部功能视图分发
    if (currentView === 'quote-preview') return renderQuotePreview();
    if (currentView === 'sales-history') return renderSalesHistory();
    if (currentView === 'sales') return renderSalesWorkspace();
    if (currentView === 'admin-login') return renderAdminLogin();
    if (currentView === 'admin') return renderAdmin();

    const handleInternalLogout = () => {
      sessionStorage.removeItem('noey_session_version');
      setInternalAuth({ isAuthenticated: false, isChecking: false });
      toast.success("已安全退出系统");
    };

    // 默认返回：安全的 Home 内部主页视图
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center font-sans relative">
        <button onClick={handleInternalLogout} className="absolute top-8 right-8 text-xs font-bold text-gray-400 hover:text-black transition-colors">
          退出系统 / Log Out
        </button>
        <div className="text-center mb-12">
          <h1 className="text-5xl font-black text-gray-900 tracking-widest mb-4">NOEY<span className="font-light">QUOTATION</span></h1>
          <p className="text-gray-500 font-bold uppercase tracking-widest text-sm">诺一家具 · 核心报价引擎 V2.0.1</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-6xl w-full px-6">
          <button onClick={enterSalesWorkspace} className="bg-white p-10 rounded-3xl shadow-xl hover:shadow-2xl border-2 border-transparent hover:border-black text-left group transition-all">
            <div className="text-5xl mb-6 group-hover:scale-110 transition-transform origin-left">💻</div>
            <h2 className="text-2xl font-black text-gray-900 mb-2">Quote Studio</h2>
            <p className="text-gray-500 font-medium text-sm">业务前线：建立订单、配置柜体方案、选择材料工艺，并实时生成精准报价</p>
          </button>

          <button onClick={() => setCurrentView('sales-history')} className="bg-white p-10 rounded-3xl shadow-xl hover:shadow-2xl border-2 border-transparent hover:border-blue-500 text-left group transition-all">
            <div className="text-5xl mb-6 grayscale group-hover:scale-110 transition-transform origin-left">📂</div>
            <h2 className="text-2xl font-black text-gray-900 mb-2">Quote Archive</h2>
            <p className="text-gray-500 font-medium text-sm">管理历史报价，支持编辑或预览，生成客户报价</p>
          </button>
    
          <button onClick={() => setCurrentView('admin-login')} className="bg-white p-10 rounded-3xl shadow-xl hover:shadow-2xl border-2 border-transparent hover:border-gray-300 text-left group transition-all">
            <div className="text-5xl mb-6 grayscale group-hover:scale-110 transition-transform origin-left">⚙️</div>
            <h2 className="text-2xl font-black text-gray-800 mb-2">System Hub</h2>
            <p className="text-gray-500 font-medium text-sm">系统管理：维护材料库、配置规则及基础业务数据</p>
          </button>
        </div>

        <div className="w-full text-center pb-12 pt-8 flex flex-col items-center justify-center">
          <div className="w-12 h-12 rounded-full bg-white shadow-sm border border-gray-100 flex items-center justify-center p-2.5 mb-5">
             <img src="/LOGO英版.png" alt="NOEY" className="w-full h-full object-contain opacity-90" />
          </div>
          <div className="text-[11px] font-black text-gray-800 uppercase tracking-[0.25em] mb-2">NOEY FURNITURE MANUFACTURE</div>
          <div className="text-[9px] font-medium text-gray-400 uppercase tracking-[0.2em] mb-6">OUR PROMISE YOUR SATISFACTION</div>
          <div className="w-8 border-b border-gray-300 mb-6"></div>
          <div className="text-[9px] font-medium text-gray-400 tracking-wider">© 2026 NOEY. All Rights Reserved.</div>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* 【修复 1 & 2】：全局挂载 Toaster，彻底脱离具体页面的生命周期，不管路由怎么跳，它永远存在！ */}
      <Toaster 
        position="top-center"
        toastOptions={{
          duration: 2000,
          style: {
            fontSize: '14px',
            borderRadius: '8px',
            padding: '10px 16px'
          }
        }}
      />
      {/* 动态渲染子视图 */}
      {renderActiveView()}
    </>
  );
}

const QuoteClientStandalone = ({ quoteId, supabase, NativeSignaturePad, DEFAULT_TERMS }) => {
  const [previewData, setPreviewData] = React.useState(null);
  const [rules, setRules] = React.useState({});
  const [isLoading, setIsLoading] = React.useState(true);
  const [errorType, setErrorType] = React.useState(null);

  const loadQuoteData = React.useCallback(async () => {
    setIsLoading(true);
    setErrorType(null);
    try {
      const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('TIMEOUT')), 15000));

      const fetchTask = async () => {
        const { data: ruleData } = await supabase.from('pricing_rules').select('*').limit(1);
        if (ruleData && ruleData.length > 0) setRules(ruleData[0]);

        const { data: quoteData, error: quoteErr } = await supabase.from('quotes').select('*').eq('id', quoteId).single();
        if (quoteErr || !quoteData) throw new Error('NOT_FOUND');

        const { data: cabData, error: cabErr } = await supabase.from('quote_cabinets').select('*').eq('quote_id', quoteData.id);
        if (cabErr) throw new Error('NETWORK_ERROR');

        let upgData = [];
        if (cabData && cabData.length > 0) {
          const { data: uData, error: upgErr } = await supabase.from('quote_upgrades').select('*').in('cabinet_id', cabData.map(c => c.id));
          if (upgErr) throw new Error('NETWORK_ERROR');
          upgData = uData || [];
        }

        const sortedCabs = (cabData || []).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
        return { quote: quoteData, cabinets: sortedCabs, upgrades: upgData };
      };

      const result = await Promise.race([fetchTask(), timeout]);
      setPreviewData(result);
    } catch (err) {
      if (err.message === 'NOT_FOUND') setErrorType('NOT_FOUND');
      else setErrorType('NETWORK_ERROR');
    } finally {
      setIsLoading(false);
    }
  }, [quoteId, supabase]);

  React.useEffect(() => {
    let isMounted = true;
    loadQuoteData();
    return () => { isMounted = false; };
  }, [loadQuoteData]);

  const handleConfirmSignature = async (base64Image) => {
    setIsLoading(true);
    try {
      const now = new Date().toISOString();
      await supabase.from('quotes').update({
        customer_signature: base64Image,
        is_signed: true,
        signed_at: now,
        terms_locked: true,
        status: '已确认签字'
      }).eq('id', previewData.quote.id);

      setPreviewData(prev => ({
        ...prev,
        quote: { ...prev.quote, customer_signature: base64Image, is_signed: true, signed_at: now, terms_locked: true, status: '已确认签字' }
      }));
    } catch (err) {
      alert('签字提交失败，请重试');
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center p-6 font-sans">
        <div className="w-10 h-10 border-4 border-black border-t-transparent rounded-full animate-spin mb-4"></div>
        <div className="text-xs font-bold text-gray-500 tracking-widest uppercase">NOEY QUOTATION · 载入中...</div>
      </div>
    );
  }

// 弱网强容错交互界面，决不跳回主页
  if (errorType) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center p-6 font-sans">
        <div className="bg-white p-8 rounded-3xl shadow-xl max-w-sm w-full text-center border border-gray-200">
          <div className="text-5xl mb-6">{errorType === 'NOT_FOUND' ? '📭' : '📡'}</div>
          <div className="text-lg font-black text-gray-900 mb-2">
            {errorType === 'NOT_FOUND' ? '链接已失效' : '网络连接异常'}
          </div>
          <div className="text-xs font-bold text-gray-500 mb-8">
            {errorType === 'NOT_FOUND' ? '该报价单不存在或已被系统移除' : '报价单读取超时，请检查您的移动网络设置后重试'}
          </div>
          {errorType === 'NETWORK_ERROR' && (
            <button onClick={loadQuoteData} className="w-full bg-black text-white font-bold py-3.5 rounded-xl text-sm transition-transform active:scale-95 shadow-lg hover:shadow-xl">
              重新加载报价
            </button>
          )}
        </div>
      </div>
    );
  }

  const { quote, cabinets, upgrades } = previewData;

  return (
    <div className="min-h-screen bg-gray-50 font-sans flex flex-col pb-28 selection:bg-black selection:text-white">
      {/* 顶部 Header */}
      <div className="bg-white py-6 shadow-sm flex flex-col items-center sticky top-0 z-10 border-b border-gray-200">
        <img src="/LOGO英版.png" alt="NOEY" className="h-8 mb-2 object-contain" />
        <div className="text-xs font-black text-gray-900 tracking-widest uppercase">Quotation Review</div>
      </div>

      {/* 基础信息 */}
      <div className="p-4 mt-2">
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-200 space-y-3 text-sm">
          <div className="flex justify-between items-center border-b border-gray-100 pb-3 mb-1">
            <span className="text-gray-500 font-bold">订单编号</span>
            <span className="font-mono font-black text-base">{quote.quote_no}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500 font-bold">出单日期</span>
            <span className="font-bold text-gray-800">{new Date(quote.updated_at || quote.created_at).toLocaleDateString('zh-CN')}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500 font-bold">客户名称</span>
            <span className="font-black text-gray-900">{quote.customer_name || '-'}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500 font-bold">联系电话</span>
            <span className="font-bold text-gray-900">{quote.customer_phone || '-'}</span>
          </div>
          <div className="flex justify-between items-start">
            <span className="text-gray-500 font-bold whitespace-nowrap">交付地址</span>
            <span className="font-bold text-gray-800 text-right">{quote.delivery_address || '-'}</span>
          </div>
        </div>
      </div>

      {/* 明细方案（仅存在空间柜体时渲染） */}
       {cabinets.length > 0 && (
       <div className="px-4 mt-2">
        <h2 className="text-sm font-black text-gray-900 tracking-widest uppercase mb-4 pl-3 border-l-4 border-black">定制方案明细</h2>
        <div className="space-y-6">
          {cabinets.map((cab, idx) => {
              const cabUpgs = upgrades.filter(u => u.cabinet_id === cab.id)
                        .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0)); // 严格对齐最终视觉排序
              const w = parseFloat(cab.width) || 0;
              const h = parseFloat(cab.height) || 0;
              const isArea = h > (rules?.height_threshold || 1000);
              
              const fallbackQty = Number(cab.snap_calc_area || cab.quantity || 0);
              const displayQty = fallbackQty > 0 ? fallbackQty : (isArea ? Math.max((w * h) / 1000000, rules?.minimum_area || 1) : Math.max(w / 1000, (rules?.minimum_width || 1000) / 1000));
              const unitLabel = isArea ? '㎡' : 'm';

              const cabUnitPrice = Number(cab.snap_final_cabinet_price || 0);
              const doorUnitPrice = Number(cab.snap_final_door_price || 0);
              const hasNoDoor = !cab.door_mat_id || doorUnitPrice === 0 || (cab.snap_door_brand || '').includes('无门板');

              const excessDepthFee = Number(cab.excess_depth_fee || 0);
              const upgradesTotal = cabUpgs.reduce((sum, upg) => sum + Number(upg.snap_upgrade_price || 0), 0);
              const unitTotal = Number(cab.cabinet_total_price || 0) + (cab.countertop?.enabled ? Number(cab.countertop.subtotal || 0) : 0);
              const cabinetAndDoorSubtotal = Number(cab.cabinet_total_price || 0) - upgradesTotal;

              const openCabinetSalesPrice = cab.snap_base_cabinet_cost ? Number(cab.snap_base_cabinet_cost) : Math.max(0, Number(cab.cabinet_total_price || 0) - excessDepthFee - upgradesTotal);
              const comprehensiveTotalAmount = hasNoDoor ? openCabinetSalesPrice : ((cabUnitPrice + doorUnitPrice) * displayQty);
              let comprehensiveUnitPrice = displayQty > 0 ? (comprehensiveTotalAmount / displayQty) : 0;

              if (comprehensiveUnitPrice === 0 && Number(cab.cabinet_total_price) > 0 && displayQty > 0) {
                 comprehensiveUnitPrice = Number(cab.cabinet_total_price) / displayQty;
              }

              // 【修复：材质识别兜底逻辑】
                    const material = 
                      cab.material_type || 
                      cab.snap_cabinet_material_name || // 系统实际保存材料名称的快照字段
                      cab.snap_cabinet_material || 
                      cab.cabinet_material || 
                      '';
                      
                    const isStone = material.includes('石');

                    console.log("材质识别", {
                      raw: cab.material_type,
                      snap_name: cab.snap_cabinet_material_name,
                      fallback1: cab.snap_cabinet_material,
                      fallback2: cab.cabinet_material,
                      final: material,
                      isStone
                    });
              const stoneTotal = cabinetAndDoorSubtotal + (Number(cab.countertop?.subtotal) || 0) + upgradesTotal + Number(cab.excess_depth_fee || 0);
              const stoneUnitPrice = displayQty > 0 ? stoneTotal / displayQty : 0;

              if (isStone) {
                console.log("石材柜调试", {
                  cabinetAndDoorSubtotal,
                  countertop: cab.countertop?.subtotal,
                  upgradesTotal,
                  excessDepthFee: Number(cab.excess_depth_fee || 0),
                  stoneTotal
                });
              }

              const dispCabType = cab.snap_cabinet_material_name || cab.cabinet_material_remark || '系统柜体';
              const dispDoorType = cab.snap_door_material_name || (cab.snap_door_brand && !cab.snap_door_brand.includes('系统') ? cab.snap_door_brand : '定制门板');

              let specialItemsText = (cab.countertop?.specialItems || []).map(sp => `${sp.name}×${sp.quantity}×¥${sp.unitPrice}`).join('，');
              let combinedRemark = cab.countertop?.remark || '';
              if (specialItemsText) {
                  combinedRemark = combinedRemark ? `${combinedRemark} ｜ 特殊工艺费：${specialItemsText}` : `特殊工艺费：${specialItemsText}`;
              }

              return (
                <div key={cab.id} className="bg-white rounded-xl shadow-sm overflow-hidden border border-gray-200 mb-6">
                  
                  <div className="bg-gray-900 text-white p-3 flex justify-between items-center">
                    <div className="font-black text-sm">{idx + 1}. {cab.name}</div>
                    <div className="text-sm font-bold text-white">¥ {unitTotal.toFixed(2)}</div>
                  </div>

                  {/* 柜体与门板卡片 (无条件渲染) */}
                  <div className="p-3 grid grid-cols-1 md:grid-cols-2 gap-3 leading-snug">
                    <div className="bg-gray-50 p-3 rounded-lg border border-gray-100 text-xs space-y-1.5">
                       <div className="font-bold text-gray-900 border-b border-gray-200 pb-1 mb-1.5">柜体配置</div>
                       <div className="flex justify-between"><span className="text-gray-500 font-normal">材料类型</span><span className="font-bold text-gray-900">{dispCabType}</span></div>
                       <div className="flex justify-between"><span className="text-gray-500 font-normal">指定品牌</span><span className="font-bold text-gray-900">{cab.snap_cabinet_brand || '-'}</span></div>
                       <div className="flex justify-between"><span className="text-gray-500 font-normal">颜色款式</span><span className="font-bold text-gray-900">{cab.snap_cabinet_color || '-'}</span></div>
                       {cab.cabinet_material_remark && <div className="mt-1 pt-1.5 border-t border-gray-100 flex justify-between items-start"><span className="text-gray-500 font-normal">备注</span><span className="font-bold text-rose-600 text-right">{cab.cabinet_material_remark}</span></div>}
                    </div>

                    <div className="bg-gray-50 p-3 rounded-lg border border-gray-100 text-xs space-y-1.5">
                       <div className="font-bold text-gray-900 border-b border-gray-200 pb-1 mb-1.5">门板配置</div>
                       {hasNoDoor ? (
                         <div className="text-gray-500 font-normal">开放式柜体 (无门板)</div>
                       ) : (
                         <>
                           <div className="flex justify-between"><span className="text-gray-500 font-normal">材料类型</span><span className="font-bold text-gray-900">{dispDoorType}</span></div>
                           <div className="flex justify-between"><span className="text-gray-500 font-normal">指定品牌</span><span className="font-bold text-gray-900">{cab.snap_door_brand || '-'}</span></div>
                           <div className="flex justify-between"><span className="text-gray-500 font-normal">颜色款式</span><span className="font-bold text-gray-900">{cab.snap_door_color || '-'}</span></div>
                           <div className="flex justify-between"><span className="text-gray-500 font-normal">表面工艺</span><span className="font-bold text-gray-900">{cab.snap_door_surface_finish || '-'}</span></div>
                           {cab.door_material_remark && <div className="mt-1 pt-1.5 border-t border-gray-100 flex justify-between items-start"><span className="text-gray-500 font-normal">备注</span><span className="font-bold text-rose-600 text-right">{cab.door_material_remark}</span></div>}
                         </>
                       )}
                    </div>
                  </div>

                  {/* 1. 板式柜计算行 (非石材时，保留在柜门配置正下方) */}
                  {!isStone && (
                    <>
                      <div className="px-3 py-1.5 bg-gray-50 border-t border-b border-gray-200 text-xs">
                        <span className="text-gray-500 font-normal">尺寸：</span><span className="font-bold text-gray-900 whitespace-nowrap">W{cab.width}×H{cab.height}×D{cab.depth}</span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 w-full px-3 py-2 bg-gray-50 border-b border-gray-200 text-xs items-center">
                        <div><span className="text-gray-500 font-normal">{isArea ? '面积' : '长度'}：</span><span className="font-bold text-gray-900">{displayQty.toFixed(2)}{unitLabel}</span></div>
                        <div><span className="text-gray-500 font-normal">单价：</span><span className="font-bold text-gray-900">¥{comprehensiveUnitPrice.toFixed(2)}/{unitLabel}</span></div>
                        <div className="text-right"><span className="text-gray-500 font-normal mr-1">小计：</span><span className="font-bold text-gray-900">¥{cabinetAndDoorSubtotal.toFixed(2)}</span></div>
                      </div>
                    </>
                  )}

                  {/* 2. 台面配置 (配置无条件渲染，计算行由 isStone 隐藏) */}
                  {cab.countertop && cab.countertop.enabled && (
                    <div className="p-0 border-b border-gray-200">
                      <div className="p-3">
                        <div className="bg-gray-50 p-3 rounded-lg border border-gray-100 text-xs space-y-1.5">
                           <div className="font-bold text-gray-900 border-b border-gray-200 pb-1 mb-1.5">台面配置</div>
                           <div className="flex justify-between"><span className="text-gray-500 font-normal">材料类型</span><span className="font-bold text-gray-900">{cab.countertop.material || '-'} {cab.countertop.type || ''}</span></div>
                           <div className="flex justify-between"><span className="text-gray-500 font-normal">指定型号</span><span className="font-bold text-gray-900">{cab.countertop.model || '-'}</span></div>
                           <div className="flex justify-between"><span className="text-gray-500 font-normal">指定品牌</span><span className="font-bold text-gray-900">{cab.countertop.brand || '-'}</span></div>
                           {combinedRemark && <div className="mt-1 pt-1.5 border-t border-gray-100 flex justify-between items-start"><span className="text-gray-500 font-normal">备注</span><span className="font-bold text-rose-600 text-right">{combinedRemark}</span></div>}
                        </div>
                      </div>
                      
                      {!isStone && (
                        <div className="grid grid-cols-3 gap-2 w-full px-3 py-2 bg-gray-50 text-xs items-center">
                           <div><span className="text-gray-500 font-normal">长度：</span><span className="font-bold text-gray-900">{cab.countertop.quantity}{cab.countertop.unit}</span></div>
                           <div><span className="text-gray-500 font-normal">单价：</span><span className="font-bold text-gray-900">¥{Number(cab.countertop.unitPrice || cab.countertop.unit_price || 0).toFixed(2)}/{cab.countertop.unit}</span></div>
                           <div className="text-right"><span className="text-gray-500 font-normal mr-1">小计：</span><span className="font-bold text-gray-900">¥{Number(cab.countertop.subtotal || 0).toFixed(2)}</span></div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 3. 石材柜计算行 (物理移动到了台面模块的下方作为最终收口) */}
                  {isStone && (
                    <>
                      <div className="px-3 py-1.5 bg-gray-50 border-b border-gray-200 text-xs">
                        <span className="text-gray-500 font-normal">尺寸：</span><span className="font-bold text-gray-900 whitespace-nowrap">W{cab.width}×H{cab.height}×D{cab.depth}</span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 w-full px-3 py-2 bg-gray-50 border-b border-gray-200 text-xs items-center">
                        <div><span className="text-gray-500 font-normal">{isArea ? '面积' : '长度'}：</span><span className="font-bold text-gray-900">{displayQty.toFixed(2)}{unitLabel}</span></div>
                        <div><span className="text-gray-500 font-normal">单价：</span><span className="font-bold text-gray-900">¥{stoneUnitPrice.toFixed(2)}/{unitLabel}</span></div>
                        <div className="text-right"><span className="text-gray-500 font-normal mr-1">小计：</span><span className="font-bold text-gray-900">¥{stoneTotal.toFixed(2)}</span></div>
                      </div>
                    </>
                  )}

                  {cabUpgs.length > 0 && (
                    <div className="p-0 border-b border-gray-200">
                      <div className="p-3 border-b border-gray-100">
                        <div className="font-bold text-gray-900 pb-1 mb-1 text-xs">升级工艺与五金</div>
                      </div>
                      <div className="space-y-0 text-[10px] md:text-xs">
                         {cabUpgs.map((upg, i) => {
                           const isChild = !!upg.parent_record_id;
                           return (
                             <div key={upg.id} className={`px-3 py-2 border-b border-gray-50 last:border-0 ${isChild ? 'bg-gray-50/50 pl-5 border-l-2 border-gray-200' : ''}`}>
                                <div className="font-bold text-gray-900 break-words">
                                  {isChild ? '↳ ' : ''}{upg.snap_upgrade_name}
                                  {upg.remark && <span className="text-rose-600 font-normal ml-1 text-[10px]">({upg.remark})</span>}
                                </div>
                                <div className="grid grid-cols-3 gap-2 mt-1 items-center">
                                  <div>
                                    <span className="text-gray-500 font-normal">数量：</span>
                                    <span className="font-bold text-gray-900">{upg.quantity}{upg.unit}</span>
                                  </div>
                                  <div>
                                    <span className="text-gray-500 font-normal">单价：</span>
                                    <span className="font-bold text-gray-900">¥{Number(upg.snap_final_unit_price || upg.snap_unit_price || 0).toFixed(2)}/{upg.unit}</span>
                                  </div>
                                  <div className="text-right">
                                    <span className="text-gray-500 font-normal mr-1">小计：</span>
                                    <span className="font-bold text-gray-900">¥{Number(upg.snap_upgrade_price || 0).toFixed(2)}</span>
                                  </div>
                                </div>
                             </div>
                           );
                         })}
                      </div>
                    </div>
                  )}
                  
                  {excessDepthFee > 0 && (
                    <div className="bg-rose-50 px-4 py-2 border-t border-rose-100 flex justify-between text-xs">
                      <span className="text-gray-500 font-normal">超出标准深度附加费</span>
                      <span className="font-bold text-gray-900">+ ¥{excessDepthFee.toFixed(2)}</span>
                    </div>
                  )}

                </div>
              );
            })}
        </div>
      </div>

      )}

      {/* 【第二阶段统一版】：客户分享端 定制板件明细与升级工艺（双独立合计行，严格遵循客户权限） */}
      {(() => {
        const panelSummary = getPanelsDisplaySummary(quote.custom_panels, rules?.panel_min_area || 0.1);
        if (!panelSummary.hasPanels) return null;

        return (
          <div className="px-4 mt-6">
            {/* 1. 区块标题：右侧仅保留板件数量，不显示总价 */}
            <div className="flex justify-between items-end mb-4">
              <h2 className="text-sm font-black text-gray-900 tracking-widest uppercase pl-3 border-l-4 border-black">
                定制板件明细
              </h2>
              <span className="text-[10px] text-gray-500 font-bold uppercase tracking-widest">/ {panelSummary.rows.length} ITEM(S)</span>
            </div>

            {/* 2. 板件明细卡片列表 + 独立板件合计行 */}
            <div className="space-y-4">
              {panelSummary.rows.map(({ panel, seq, calc }) => (
                <div key={panel.id || seq} className="bg-white rounded-xl shadow-sm overflow-hidden border border-gray-200">
                  <div className="bg-gray-900 text-white p-3 flex justify-between items-center">
                    <div className="font-black text-sm">{seq}. {panel.name || '定制板件'}</div>
                    <div className="text-sm font-bold text-white">¥ {calc.panelBaseCost.toFixed(2)}</div>
                  </div>

                  <div className="p-3">
                    <div className="bg-gray-50 p-3 rounded-lg border border-gray-100 text-xs space-y-1.5">
                      <div className="flex justify-between">
                        <span className="text-gray-500 font-normal">材料类型</span>
                        <span className="font-bold text-gray-900">{panel.snap_door_name || '-'}</span>
                      </div>
                      {panel.snap_door_surface_finish && (
                        <div className="flex justify-between">
                          <span className="text-gray-500 font-normal">表面工艺</span>
                          <span className="font-bold text-gray-900">{panel.snap_door_surface_finish}</span>
                        </div>
                      )}
                      {panel.snap_door_brand && (
                        <div className="flex justify-between">
                          <span className="text-gray-500 font-normal">指定品牌</span>
                          <span className="font-bold text-gray-900">{panel.snap_door_brand}</span>
                        </div>
                      )}
                      {panel.snap_door_color && (
                        <div className="flex justify-between">
                          <span className="text-gray-500 font-normal">颜色款式</span>
                          <span className="font-bold text-gray-900">{panel.snap_door_color}</span>
                        </div>
                      )}
                      {panel.open_direction && (
                        <div className="flex justify-between">
                          <span className="text-gray-500 font-normal">开门方向</span>
                          <span className="font-bold text-gray-900">{panel.open_direction}</span>
                        </div>
                      )}
                      {panel.remark && (
                        <div className="mt-1 pt-1.5 border-t border-gray-100 flex justify-between items-start">
                          <span className="text-gray-500 font-normal">备注</span>
                          <span className="font-bold text-rose-600 text-right">{panel.remark}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="px-3 py-1.5 bg-gray-50 border-t border-b border-gray-200 text-xs flex justify-between items-center">
                    <div>
                      <span className="text-gray-500 font-normal">尺寸：</span>
                      <span className="font-bold text-gray-900 whitespace-nowrap">W{panel.width || 0}×H{panel.height || 0}</span>
                    </div>
                    <div>
                      <span className="text-gray-500 font-normal">数量：</span>
                      <span className="font-bold text-gray-900">{calc.qty} 块</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 w-full px-3 py-2 bg-gray-50 text-xs items-center">
                    <div>
                      <span className="text-gray-500 font-normal">面积：</span>
                      <span className="font-bold text-gray-900">{calc.totalBillableArea.toFixed(3)}㎡</span>
                    </div>
                    <div>
                      <span className="text-gray-500 font-normal">单价：</span>
                      <span className="font-bold text-gray-900">¥{calc.finalUnitPrice.toFixed(2)}/㎡</span>
                    </div>
                    <div className="text-right">
                      <span className="text-gray-500 font-normal mr-1">小计：</span>
                      <span className="font-bold text-gray-900">¥{calc.panelBaseCost.toFixed(2)}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* 板件明细独立合计行（面积 + 数量 + 金额） */}
            <div className="mt-3 bg-gray-50 border border-gray-300 rounded-xl px-3 py-2.5 text-xs font-black text-gray-900">
              <div className="flex justify-between items-center gap-2">
                <span className="whitespace-nowrap">合计</span>
                <div className="flex items-center gap-3 font-mono whitespace-nowrap">
                  <span>{panelSummary.totalArea.toFixed(3)}㎡</span>
                  <span>{panelSummary.totalQty} 块</span>
                  <span>¥{panelSummary.baseTotal.toFixed(2)}</span>
                </div>
              </div>
            </div>

            {/* 3. 定制板件升级工艺与五金 + 独立工艺合计行（总数量 + 总金额） */}
            {panelSummary.mergedUpgrades.length > 0 && (
              <div className="bg-white rounded-xl shadow-sm overflow-hidden border border-gray-200 mt-4">
                <div className="p-3 border-b border-gray-100">
                  <div className="font-bold text-gray-900 text-xs">定制板件升级工艺与五金</div>
                </div>
                <div className="space-y-0 text-[10px] md:text-xs">
                  {panelSummary.mergedUpgrades.map(item => (
                    <div key={item.key} className="px-3 py-2 border-b border-gray-50 last:border-0">
                      <div className="font-bold text-gray-900 break-words">{item.name}</div>
                      <div className="grid grid-cols-3 gap-2 mt-1 items-center">
                        <div>
                          <span className="text-gray-500 font-normal">数量：</span>
                          <span className="font-bold text-gray-900">
                            {Number.isInteger(item.totalQty) ? item.totalQty : item.totalQty.toFixed(2)}{item.unit}
                          </span>
                        </div>
                        <div>
                          <span className="text-gray-500 font-normal">单价：</span>
                          <span className="font-bold text-gray-900">
                            {item.calculation_type === '人工直接输金额' ? '人工计价' : `¥${item.unitPrice.toFixed(2)}/${item.unit}`}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-gray-500 font-normal mr-1">小计：</span>
                          <span className="font-bold text-gray-900">¥{item.totalAmount.toFixed(2)}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="px-3 py-2.5 bg-gray-50 border-t-2 border-gray-300 grid grid-cols-3 gap-2 items-center text-xs font-black text-gray-900">
                  <div className="whitespace-nowrap">合计</div>
                  <div className="text-center font-mono whitespace-nowrap">{panelSummary.upgradeQtyDisplay}</div>
                  <div className="text-right font-mono whitespace-nowrap">¥{panelSummary.upgradesTotal.toFixed(2)}</div>
                </div>
              </div>
            )}
          </div>
        );
      })()}
      {/* 【新增】：独立呈现的订单附加费用 (仅有数据时渲染) */}
          {quote.surcharges && quote.surcharges.length > 0 && (() => {
             // 客户端复刻基础金额的防循环算总价逻辑（空间柜体 + 定制板件统一核算）
             const cabinetBaseTotal = cabinets.reduce((sum, cab) => {
               return sum + Number(cab.cabinet_total_price || 0) + (cab.countertop?.enabled ? Number(cab.countertop.subtotal || 0) : 0);
             }, 0);
             const panelBusinessTotal = getPanelsDisplaySummary(quote.custom_panels, rules?.panel_min_area || 0.1).combinedTotal;
             const baseGrandTotal = cabinetBaseTotal + panelBusinessTotal;
             const surchargesTotal = quote.surcharges.reduce((sum, sc) => {
               let val = 0;
               if (sc.calcType === 'fixed') val = parseFloat(sc.amount) || 0;
               else if (sc.calcType === 'unit') val = (parseFloat(sc.qty) || 0) * (parseFloat(sc.amount) || 0);
               else if (sc.calcType === 'percent') val = baseGrandTotal * ((parseFloat(sc.percentage) || 0) / 100);
               return sum + val;
             }, 0);

             return (
               <div className="mt-6">
                 <h2 className="text-sm font-black text-gray-900 tracking-widest uppercase mb-3 pl-3 border-l-4 border-black">订单附加费用</h2>
                 <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                   {/* 【优化】：容器采用与升级工艺相同的 text-[10px] md:text-xs 和紧凑间距 */}
                   <div className="space-y-0 text-[10px] md:text-xs">
                     {quote.surcharges.map(sc => (
                       <div key={sc.id} className="flex justify-between items-center px-4 py-2.5 border-b border-gray-50 last:border-0">
                         <div className="flex-1 pr-4">
                           {/* 【优化】：名称字号与字重严格对齐升级工艺 */}
                           <div className="font-bold text-gray-900 break-words">{sc.name}</div>
                           <div className="text-[10px] text-gray-500 mt-0.5">
                             {sc.calcType === 'fixed' ? '固定金额计费' : sc.calcType === 'unit' ? `${sc.qty} ${sc.unit} × ¥${sc.amount}/${sc.unit}` : `基于订单基础额 × ${sc.percentage}%`}
                             {sc.remark && <span className="text-rose-600 ml-1"> ｜ 备注: {sc.remark}</span>}
                           </div>
                         </div>
                         {/* 【优化】：金额取消 text-sm，继承父级字号，保持深色与右对齐 */}
                         <div className="font-bold text-gray-900 text-right whitespace-nowrap">
                           ¥ {(() => {
                               if (sc.calcType === 'fixed') return (parseFloat(sc.amount) || 0).toFixed(2);
                               if (sc.calcType === 'unit') return ((parseFloat(sc.qty) || 0) * (parseFloat(sc.amount) || 0)).toFixed(2);
                               if (sc.calcType === 'percent') return (baseGrandTotal * ((parseFloat(sc.percentage) || 0) / 100)).toFixed(2);
                               return '0.00';
                           })()}
                         </div>
                       </div>
                     ))}
                   </div>
                   {/* 【优化】：已完整删除此处的“附加费用合计”行 */}
                 </div>
               </div>
             );
          })()}
      
      {/* 条款模块 */}
      <div className="mt-4 bg-white">
        <div className="px-6 md:px-16 print:px-8 py-8 print:py-4 bg-white border-t border-gray-200 page-break-inside-avoid">
          <div className="flex justify-center items-center mb-6">
             <div className="h-px bg-gray-200 w-12"></div>
             <h3 className="mx-4 text-sm font-black text-gray-800 tracking-widest uppercase">报价条款 Terms & Conditions</h3>
             <div className="h-px bg-gray-200 w-12"></div>
          </div>
          <div className="text-[12px] text-gray-600 leading-relaxed max-w-4xl mx-auto space-y-1.5">
            {(quote.terms_content || DEFAULT_TERMS).split('\n').map((line, idx) => {
              const text = line.trim();
              if (!text) return null;
              const isTitle = /^[一二三四五六七八九十]、/.test(text);
              return (
                <div key={idx} className={`${isTitle ? 'font-black text-gray-900 text-[13px] mt-5 mb-2' : 'pl-2'}`}>
                  {text}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 签字确认区 */}
      <div className="p-6 mt-10 bg-white border-t-[4px] border-black page-break-inside-avoid">
        <h3 className="text-sm font-black text-black tracking-[0.2em] uppercase mb-6 text-center">客户签字 Signature</h3>
        {quote.is_signed && quote.customer_signature ? (
           <div className="w-full flex flex-col items-center border-2 border-gray-100 p-6 rounded-2xl bg-gray-50">
             <img src={quote.customer_signature} alt="Client Signature" className="h-32 object-contain border-b border-gray-300 px-4 pb-4 w-full" />
             <div className="mt-4 text-xs font-bold text-gray-500">✅ 本报价单已由客户确认无误</div>
             <div className="mt-1 text-xs font-mono text-gray-400">确认时间: {new Date(quote.signed_at).toLocaleString('zh-CN')}</div>
           </div>
        ) : (
           <NativeSignaturePad onSave={handleConfirmSignature} />
        )}
      </div>

      {/* 底部悬浮总价 */}
      <div className="fixed bottom-0 left-0 right-0 bg-black text-white px-6 py-4 flex justify-between items-center z-20 shadow-[0_-10px_30px_rgba(0,0,0,0.2)] pb-safe border-t border-gray-900">
        <div className="flex flex-col">
          <span className="text-[10px] font-bold text-gray-300 uppercase tracking-widest">
            {quote.discount_final_price ? 'DISCOUNT / 最终成交价' : 'TOTAL AMOUNT / 全案总计'}
          </span>
          {quote.discount_final_price && (
             <span className="text-[10px] text-gray-500 line-through mt-0.5 font-mono">Orig: ¥{Number(quote.total_amount || 0).toFixed(2)}</span>
          )}
        </div>
        <div className="text-3xl font-black text-white">
           <span className="text-lg mr-1 font-bold">¥</span>
           {Number(quote.discount_final_price || quote.total_amount || 0).toFixed(2)}
        </div>
      </div>
    </div>
  );
};
