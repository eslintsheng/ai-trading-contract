import { logger } from '../utils/logger.js';
import { config } from '../config/config.js';
import Decimal from 'decimal.js';

/**
 * 策略分析引擎
 * 基于 AI 分析结果和价格走势做出交易决策
 */
export class StrategyEngine {
  constructor() {
    this.currentPosition = null; // 当前持仓
    this.orders = []; // 订单列表
    this.pendingOrders = []; // 挂单列表
  }

  /**
   * 分析并生成交易信号
   * @param {Object} trendAnalysis - AI 趋势分析结果
   * @param {Object} priceData - 当前价格数据
   * @returns {Object|null} 交易信号
   */
  analyze(trendAnalysis, priceData) {
    if (!trendAnalysis || trendAnalysis.signal === 'HOLD') {
      return null;
    }

    const { signal, confidence, reason } = trendAnalysis;
    const currentPrice = priceData.price;

    // 如果置信度太低，不执行交易
    if (confidence < 0.6) {
      logger.debug(`信号置信度不足: ${confidence.toFixed(2)} < 0.6，跳过交易`);
      return null;
    }

    // 检查是否有持仓
    if (this.currentPosition) {
      return this.handleExistingPosition(signal, currentPrice, reason);
    } else {
      return this.handleNewPosition(signal, currentPrice, reason, confidence);
    }
  }

  /**
   * 处理新开仓
   */
  handleNewPosition(signal, currentPrice, reason, confidence) {
    // 计算订单大小（基于配置和置信度）
    const baseSize = new Decimal(config.trading.minOrderSize);
    const size = baseSize.times(confidence).times(config.trading.leverage);

    if (size.lessThan(config.trading.minOrderSize)) {
      logger.debug(`计算订单大小过小: ${size.toFixed(4)}，跳过`);
      return null;
    }

    return {
      action: 'OPEN',
      side: signal,
      price: currentPrice.toNumber(),
      size: size.toNumber(),
      reason,
      confidence,
      timestamp: Date.now(),
    };
  }

  /**
   * 处理已有持仓
   */
  handleExistingPosition(signal, currentPrice, reason) {
    const { side, entryPrice, size } = this.currentPosition;
    const priceChange = currentPrice.minus(entryPrice);
    const priceChangePercent = priceChange.dividedBy(entryPrice).times(100);

    // 止盈止损检查
    const stopLossPrice = entryPrice.times(1 - config.trading.stopLossPercent / 100);
    const takeProfitPrice = entryPrice.times(1 + config.trading.takeProfitPercent / 100);

    // 触发止损
    if (side === 'LONG' && currentPrice.lessThanOrEqualTo(stopLossPrice)) {
      return {
        action: 'CLOSE',
        side: 'SELL',
        price: currentPrice.toNumber(),
        size: size.toNumber(),
        reason: `止损触发 (${priceChangePercent.toFixed(2)}%)`,
        pnl: priceChange.times(size).toNumber(),
        timestamp: Date.now(),
      };
    }

    // 触发止盈
    if (side === 'LONG' && currentPrice.greaterThanOrEqualTo(takeProfitPrice)) {
      return {
        action: 'CLOSE',
        side: 'SELL',
        price: currentPrice.toNumber(),
        size: size.toNumber(),
        reason: `止盈触发 (${priceChangePercent.toFixed(2)}%)`,
        pnl: priceChange.times(size).toNumber(),
        timestamp: Date.now(),
      };
    }

    // 反向信号平仓
    if ((side === 'LONG' && signal === 'SELL') || (side === 'SHORT' && signal === 'BUY')) {
      return {
        action: 'CLOSE',
        side: signal,
        price: currentPrice.toNumber(),
        size: size.toNumber(),
        reason: `反向信号: ${reason}`,
        pnl: priceChange.times(size).toNumber(),
        timestamp: Date.now(),
      };
    }

    return null;
  }

  /**
   * 更新持仓状态
   */
  updatePosition(signal) {
    if (signal.action === 'OPEN') {
      this.currentPosition = {
        side: signal.side === 'BUY' ? 'LONG' : 'SHORT',
        entryPrice: new Decimal(signal.price),
        size: new Decimal(signal.size),
        timestamp: signal.timestamp,
      };
      logger.info(`📈 开仓: ${this.currentPosition.side} ${this.currentPosition.size.toFixed(4)} @ $${signal.price}`);
    } else if (signal.action === 'CLOSE') {
      if (this.currentPosition) {
        logger.info(
          `📉 平仓: ${this.currentPosition.side} ${signal.size.toFixed(4)} @ $${signal.price} | ` +
          `盈亏: $${signal.pnl?.toFixed(2) || '0.00'}`
        );
        this.currentPosition = null;
      }
    }
  }

  /**
   * 获取当前持仓信息
   */
  getCurrentPosition() {
    return this.currentPosition;
  }

  /**
   * 添加挂单
   */
  addPendingOrder(order) {
    this.pendingOrders.push({
      ...order,
      id: `order_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      status: 'PENDING',
      createdAt: Date.now(),
    });
    logger.info(`📋 添加挂单: ${order.side} ${order.size} @ $${order.price}`);
  }

  /**
   * 检查挂单是否触发
   */
  checkPendingOrders(currentPrice) {
    const triggeredOrders = [];
    
    for (const order of this.pendingOrders) {
      if (order.status !== 'PENDING') continue;

      let isTriggered = false;
      if (order.side === 'BUY' && currentPrice.lessThanOrEqualTo(order.price)) {
        isTriggered = true;
      } else if (order.side === 'SELL' && currentPrice.greaterThanOrEqualTo(order.price)) {
        isTriggered = true;
      }

      if (isTriggered) {
        order.status = 'TRIGGERED';
        triggeredOrders.push(order);
        logger.info(`⚡ 挂单触发: ${order.side} ${order.size} @ $${order.price}`);
      }
    }

    // 移除已触发的订单
    this.pendingOrders = this.pendingOrders.filter(o => o.status === 'PENDING');
    
    return triggeredOrders;
  }
}

