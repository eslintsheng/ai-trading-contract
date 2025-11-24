import Decimal from 'decimal.js';
import { logger } from '../utils/logger.js';

/**
 * 网格交易策略核心逻辑类
 */
export class GridStrategy {
  /**
   * 初始化策略
   * @param {Object} config - 策略配置
   * @param {number} config.lowerPrice - 网格下限价格
   * @param {number} config.upperPrice - 网格上限价格
   * @param {number} config.gridLines - 网格数量
   * @param {number} config.totalInvestment - 总投入资金
   */
  constructor(config) {
    this.lowerPrice = new Decimal(config.lowerPrice);
    this.upperPrice = new Decimal(config.upperPrice);
    this.gridLines = config.gridLines;
    this.grids = [];
    this.lastPrice = null;
    
    // 初始化网格
    this.initializeGrids();
  }

  /**
   * 计算并生成网格线
   */
  initializeGrids() {
    const range = this.upperPrice.minus(this.lowerPrice);
    const step = range.dividedBy(this.gridLines);

    logger.info(`初始化网格策略: ${this.lowerPrice} - ${this.upperPrice}, 网格数: ${this.gridLines}, 步长: ${step.toFixed(4)}`);

    for (let i = 0; i <= this.gridLines; i++) {
      const price = this.lowerPrice.plus(step.times(i));
      this.grids.push({
        id: i,
        price: price,
        status: 'idle', // idle, filled
        type: 'line'
      });
    }
  }

  /**
   * 处理价格更新
   * @param {number|string} currentPriceRaw - 当前市场价格
   * @returns {Object|null} - 如果触发交易返回交易信号，否则返回 null
   */
  onPriceUpdate(currentPriceRaw) {
    const currentPrice = new Decimal(currentPriceRaw);
    
    if (!this.lastPrice) {
      this.lastPrice = currentPrice;
      logger.info(`初始价格记录: ${currentPrice.toFixed(4)}`);
      return null;
    }

    logger.debug(`价格更新: ${currentPrice.toFixed(4)}`);

    let signal = null;

    // 遍历网格线，检查穿越情况
    // 简单逻辑：
    // 1. 价格上穿网格线 -> 卖出 (Sell High)
    // 2. 价格下穿网格线 -> 买入 (Buy Low)
    
    for (const grid of this.grids) {
      // 判断价格是否穿过该网格线
      const crossedUp = this.lastPrice.lessThan(grid.price) && currentPrice.greaterThanOrEqualTo(grid.price);
      const crossedDown = this.lastPrice.greaterThan(grid.price) && currentPrice.lessThanOrEqualTo(grid.price);

      if (crossedUp) {
        logger.info(`🔥 价格上穿网格线 #${grid.id} (${grid.price.toFixed(4)}) - 触发卖出信号`);
        signal = { type: 'SELL', price: grid.price.toNumber(), gridId: grid.id };
      } else if (crossedDown) {
        logger.info(`💧 价格下穿网格线 #${grid.id} (${grid.price.toFixed(4)}) - 触发买入信号`);
        signal = { type: 'BUY', price: grid.price.toNumber(), gridId: grid.id };
      }
    }

    this.lastPrice = currentPrice;
    return signal;
  }
}

