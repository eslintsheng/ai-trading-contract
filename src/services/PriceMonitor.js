import { Web3Service } from '../services/Web3Service.js';
import { config } from '../config/config.js';
import { logger } from '../utils/logger.js';
import Decimal from 'decimal.js';

/**
 * 价格监听服务
 * 持续监听链上价格变化，维护价格历史记录
 */
export class PriceMonitor {
  constructor() {
    this.web3Service = new Web3Service();
    this.priceHistory = [];
    this.currentPrice = null;
    this.isRunning = false;
    this.listeners = new Set(); // 价格更新监听器
  }

  /**
   * 启动价格监听
   */
  async start() {
    if (this.isRunning) {
      logger.warn('价格监听服务已在运行');
      return;
    }

    this.isRunning = true;
    logger.info('📊 价格监听服务启动...');

    while (this.isRunning) {
      try {
        const price = await this.web3Service.getCurrentPrice();
        
        if (price && price > 0) {
          const priceData = {
            price: new Decimal(price),
            timestamp: Date.now(),
            change: this.currentPrice 
              ? new Decimal(price).minus(this.currentPrice)
              : new Decimal(0),
            changePercent: this.currentPrice
              ? new Decimal(price).minus(this.currentPrice).dividedBy(this.currentPrice).times(100)
              : new Decimal(0),
          };

          // 更新当前价格
          this.currentPrice = price;

          // 添加到历史记录
          this.priceHistory.push(priceData);
          
          // 限制历史记录大小
          if (this.priceHistory.length > config.priceMonitor.historySize) {
            this.priceHistory.shift();
          }

          // 通知所有监听器
          this.notifyListeners(priceData);

          // 记录价格变化
          if (priceData.change.abs().greaterThan(0.01)) {
            logger.info(
              `💰 价格更新: $${price.toFixed(2)} | ` +
              `变化: ${priceData.change.toFixed(2)} (${priceData.changePercent.toFixed(2)}%)`
            );
          }
        }

        await new Promise(resolve => 
          setTimeout(resolve, config.priceMonitor.interval)
        );
      } catch (error) {
        logger.error(`价格监听错误: ${error.message}`);
        await new Promise(resolve => setTimeout(resolve, 5000));
      }
    }
  }

  /**
   * 停止价格监听
   */
  stop() {
    this.isRunning = false;
    logger.info('价格监听服务已停止');
  }

  /**
   * 注册价格更新监听器
   */
  onPriceUpdate(callback) {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  /**
   * 通知所有监听器
   */
  notifyListeners(priceData) {
    this.listeners.forEach(callback => {
      try {
        callback(priceData);
      } catch (error) {
        logger.error(`监听器回调错误: ${error.message}`);
      }
    });
  }

  /**
   * 获取价格历史
   */
  getPriceHistory(count = 50) {
    return this.priceHistory.slice(-count);
  }

  /**
   * 获取当前价格
   */
  getCurrentPrice() {
    return this.currentPrice;
  }

  /**
   * 计算技术指标
   */
  calculateIndicators() {
    if (this.priceHistory.length < 10) {
      return null;
    }

    const prices = this.priceHistory.slice(-20).map(p => p.price.toNumber());
    const avgPrice = prices.reduce((a, b) => a + b, 0) / prices.length;
    
    // 计算简单移动平均
    const sma = avgPrice;
    
    // 计算波动率
    const variance = prices.reduce((sum, p) => sum + Math.pow(p - avgPrice, 2), 0) / prices.length;
    const volatility = Math.sqrt(variance);
    
    // 计算趋势（最近价格 vs 平均价格）
    const recentPrice = prices[prices.length - 1];
    const trend = recentPrice > avgPrice ? 'UP' : 'DOWN';
    const trendStrength = Math.abs(recentPrice - avgPrice) / avgPrice * 100;

    return {
      sma,
      volatility,
      trend,
      trendStrength,
      currentPrice: recentPrice,
    };
  }
}

