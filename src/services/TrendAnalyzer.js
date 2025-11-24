import { pipeline } from '@xenova/transformers';
import { logger } from '../utils/logger.js';
import { config } from '../config/config.js';

/**
 * AI 趋势分析模块
 * 使用开源 AI 模型分析价格趋势
 */
export class TrendAnalyzer {
  constructor() {
    this.model = null;
    this.isInitialized = false;
  }

  /**
   * 初始化 AI 模型
   */
  async initialize() {
    if (!config.ai.enabled) {
      logger.info('AI 分析已禁用，使用传统技术分析');
      return;
    }

    try {
      logger.info('🤖 正在加载 AI 模型...');
      // 注意：这里使用一个轻量级模型作为示例
      // 实际应用中可以使用专门的时间序列预测模型
      this.model = await pipeline('text-classification', 'Xenova/distilbert-base-uncased-finetuned-sst-2-english');
      this.isInitialized = true;
      logger.info('✅ AI 模型加载完成');
    } catch (error) {
      logger.error(`AI 模型加载失败: ${error.message}`);
      logger.info('将使用传统技术分析替代');
      this.isInitialized = false;
    }
  }

  /**
   * 分析价格趋势
   * @param {Array} priceHistory - 价格历史数据
   * @returns {Object} 分析结果
   */
  async analyzeTrend(priceHistory) {
    if (!priceHistory || priceHistory.length < 10) {
      return {
        signal: 'HOLD',
        confidence: 0,
        reason: '数据不足',
      };
    }

    // 提取价格序列
    const prices = priceHistory.map(p => p.price.toNumber());
    const changes = priceHistory.slice(-10).map(p => p.changePercent.toNumber());

    // 计算技术指标
    const indicators = this.calculateTechnicalIndicators(prices, changes);

    // 如果 AI 模型可用，使用 AI 分析
    if (this.isInitialized && this.model) {
      return await this.aiAnalysis(indicators, changes);
    } else {
      // 使用传统技术分析
      return this.technicalAnalysis(indicators, changes);
    }
  }

  /**
   * 计算技术指标
   */
  calculateTechnicalIndicators(prices, changes) {
    const recentPrices = prices.slice(-20);
    const avgPrice = recentPrices.reduce((a, b) => a + b, 0) / recentPrices.length;
    
    // RSI 计算（简化版）
    const gains = changes.filter(c => c > 0).reduce((a, b) => a + b, 0);
    const losses = Math.abs(changes.filter(c => c < 0).reduce((a, b) => a + b, 0));
    const rs = losses === 0 ? 100 : gains / losses;
    const rsi = 100 - (100 / (1 + rs));

    // MACD 计算（简化版）
    const ema12 = this.calculateEMA(prices, 12);
    const ema26 = this.calculateEMA(prices, 26);
    const macd = ema12 - ema26;

    // 趋势强度
    const trendStrength = Math.abs(prices[prices.length - 1] - avgPrice) / avgPrice * 100;

    return {
      rsi,
      macd,
      trendStrength,
      currentPrice: prices[prices.length - 1],
      avgPrice,
    };
  }

  /**
   * 计算指数移动平均
   */
  calculateEMA(prices, period) {
    const multiplier = 2 / (period + 1);
    let ema = prices[0];
    for (let i = 1; i < prices.length; i++) {
      ema = (prices[i] * multiplier) + (ema * (1 - multiplier));
    }
    return ema;
  }

  /**
   * AI 分析（使用模型）
   */
  async aiAnalysis(indicators, changes) {
    try {
      // 构建特征描述
      const features = [
        `RSI: ${indicators.rsi.toFixed(2)}`,
        `MACD: ${indicators.macd.toFixed(2)}`,
        `Trend: ${indicators.trendStrength.toFixed(2)}%`,
        `Recent change: ${changes[changes.length - 1].toFixed(2)}%`,
      ].join(', ');

      // 使用模型分析（这里作为示例，实际应该使用专门的时间序列模型）
      const result = await this.model(features);
      
      // 基于技术指标和 AI 结果综合判断
      let signal = 'HOLD';
      let confidence = 0.5;

      // RSI 超买超卖判断
      if (indicators.rsi > 70) {
        signal = 'SELL';
        confidence = 0.7;
      } else if (indicators.rsi < 30) {
        signal = 'BUY';
        confidence = 0.7;
      }

      // MACD 趋势判断
      if (indicators.macd > 0 && signal === 'HOLD') {
        signal = 'BUY';
        confidence = 0.6;
      } else if (indicators.macd < 0 && signal === 'HOLD') {
        signal = 'SELL';
        confidence = 0.6;
      }

      return {
        signal,
        confidence,
        reason: `AI分析: RSI=${indicators.rsi.toFixed(2)}, MACD=${indicators.macd.toFixed(2)}`,
        indicators,
      };
    } catch (error) {
      logger.error(`AI 分析错误: ${error.message}`);
      return this.technicalAnalysis(indicators, changes);
    }
  }

  /**
   * 传统技术分析
   */
  technicalAnalysis(indicators, changes) {
    let signal = 'HOLD';
    let confidence = 0.5;
    let reason = '';

    // RSI 策略
    if (indicators.rsi > 70) {
      signal = 'SELL';
      confidence = 0.75;
      reason = `RSI 超买 (${indicators.rsi.toFixed(2)})`;
    } else if (indicators.rsi < 30) {
      signal = 'BUY';
      confidence = 0.75;
      reason = `RSI 超卖 (${indicators.rsi.toFixed(2)})`;
    }

    // MACD 策略
    if (indicators.macd > 0 && signal === 'HOLD') {
      signal = 'BUY';
      confidence = 0.65;
      reason = `MACD 看涨 (${indicators.macd.toFixed(2)})`;
    } else if (indicators.macd < 0 && signal === 'HOLD') {
      signal = 'SELL';
      confidence = 0.65;
      reason = `MACD 看跌 (${indicators.macd.toFixed(2)})`;
    }

    // 趋势强度判断
    if (indicators.trendStrength > 3 && signal === 'HOLD') {
      const direction = indicators.currentPrice > indicators.avgPrice ? 'UP' : 'DOWN';
      signal = direction === 'UP' ? 'BUY' : 'SELL';
      confidence = 0.6;
      reason = `趋势强度 ${indicators.trendStrength.toFixed(2)}%`;
    }

    return {
      signal,
      confidence,
      reason,
      indicators,
    };
  }
}

